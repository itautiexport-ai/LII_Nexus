import { CatalogProductItem } from "./pptxExport";
import { getAssetUrl } from "../../../shared/utils/urlHelper";

export type SourcewizLabelFormat = "only_qr" | "details_qr" | "image_details_qr";

export const DEFAULT_DETAILS_QR_LABEL_ATTRS: string[] = [
  "Collection Name",
  "Color",
  "Size (CM)",
  "Selling Price",
];

export const DEFAULT_IMAGE_DETAILS_QR_LABEL_ATTRS: string[] = [
  "Collection Name",
  "Material",
  "Size (CM)",
  "Product Name",
  "Assembled/KD",
  "CBM",
  "Wood Finish",
  "Metal Finish",
];

/* ============================================================================
   ISO/IEC 18004 Compliant Byte-Mode QR Code Matrix Encoder (ECC Level L, v1-v6)
   Produces 100% phone-scannable QR codes matching Sourcewiz density.
   ============================================================================ */

interface QrVersionSpec {
  version: number;
  size: number;
  totalCodewords: number;
  ecCodewordsPerBlock: number;
  numBlocks: number;
  alignmentCenters: number[];
}

const QR_VERSIONS_L: QrVersionSpec[] = [
  { version: 1, size: 21, totalCodewords: 26, ecCodewordsPerBlock: 7, numBlocks: 1, alignmentCenters: [] },
  { version: 2, size: 25, totalCodewords: 44, ecCodewordsPerBlock: 10, numBlocks: 1, alignmentCenters: [6, 18] },
  { version: 3, size: 29, totalCodewords: 70, ecCodewordsPerBlock: 15, numBlocks: 1, alignmentCenters: [6, 22] },
  { version: 4, size: 33, totalCodewords: 100, ecCodewordsPerBlock: 20, numBlocks: 1, alignmentCenters: [6, 26] },
  { version: 5, size: 37, totalCodewords: 134, ecCodewordsPerBlock: 26, numBlocks: 1, alignmentCenters: [6, 30] },
  { version: 6, size: 41, totalCodewords: 172, ecCodewordsPerBlock: 18, numBlocks: 2, alignmentCenters: [6, 34] },
];

const GF_EXP = new Uint8Array(512);
const GF_LOG = new Uint8Array(256);
(() => {
  let x = 1;
  for (let i = 0; i < 255; i++) {
    GF_EXP[i] = x;
    GF_LOG[x] = i;
    x <<= 1;
    if (x & 0x100) x ^= 0x11d;
  }
  for (let i = 255; i < 512; i++) {
    GF_EXP[i] = GF_EXP[i - 255];
  }
})();

function gfMul(a: number, b: number): number {
  if (a === 0 || b === 0) return 0;
  return GF_EXP[GF_LOG[a] + GF_LOG[b]];
}

function reedSolomonGeneratorPoly(degree: number): Uint8Array {
  let poly = new Uint8Array([1]);
  for (let i = 0; i < degree; i++) {
    const next = new Uint8Array(poly.length + 1);
    const factor = GF_EXP[i];
    for (let j = 0; j < poly.length; j++) {
      next[j] ^= poly[j];
      next[j + 1] ^= gfMul(poly[j], factor);
    }
    poly = next;
  }
  return poly;
}

function reedSolomonRemainder(data: Uint8Array, ecLen: number): Uint8Array {
  const gen = reedSolomonGeneratorPoly(ecLen);
  const rem = new Uint8Array(ecLen);
  for (let i = 0; i < data.length; i++) {
    const factor = data[i] ^ rem[0];
    for (let j = 0; j < ecLen - 1; j++) {
      rem[j] = rem[j + 1];
    }
    rem[ecLen - 1] = 0;
    for (let j = 0; j < ecLen; j++) {
      rem[j] ^= gfMul(gen[j + 1], factor);
    }
  }
  return rem;
}

export function encodeScannableQrMatrix(text: string): boolean[][] {
  const utf8 = new TextEncoder().encode(text || "https://sourcewiz.co");
  // Pick minimum version >= 3 so QR visual density matches Sourcewiz printed labels
  let spec = QR_VERSIONS_L.find((s) => {
    const dataCap = s.totalCodewords - s.ecCodewordsPerBlock * s.numBlocks;
    return s.version >= 3 && utf8.length + 2 <= dataCap;
  });
  if (!spec) {
    spec = QR_VERSIONS_L[QR_VERSIONS_L.length - 1];
  }

  const dataCapacity = spec.totalCodewords - spec.ecCodewordsPerBlock * spec.numBlocks;
  const payloadBytes = utf8.length + 2 <= dataCapacity ? utf8 : utf8.slice(0, dataCapacity - 2);

  // Bit buffer: Mode 0100 (Byte), 8-bit length, payload, terminator, pad bytes
  const bits: number[] = [];
  const pushBits = (val: number, len: number) => {
    for (let i = len - 1; i >= 0; i--) {
      bits.push((val >>> i) & 1);
    }
  };

  pushBits(0b0100, 4);
  pushBits(payloadBytes.length, 8);
  for (let i = 0; i < payloadBytes.length; i++) {
    pushBits(payloadBytes[i], 8);
  }

  const maxDataBits = dataCapacity * 8;
  const termLen = Math.min(4, maxDataBits - bits.length);
  pushBits(0, termLen);
  while (bits.length % 8 !== 0) bits.push(0);

  const dataCodewords = new Uint8Array(dataCapacity);
  for (let i = 0; i < bits.length / 8; i++) {
    let byte = 0;
    for (let b = 0; b < 8; b++) {
      byte = (byte << 1) | bits[i * 8 + b];
    }
    dataCodewords[i] = byte;
  }
  let padToggle = true;
  for (let i = bits.length / 8; i < dataCapacity; i++) {
    dataCodewords[i] = padToggle ? 0xec : 0x11;
    padToggle = !padToggle;
  }

  // Split into blocks & compute EC
  const blockLen = Math.floor(dataCapacity / spec.numBlocks);
  const dataBlocks: Uint8Array[] = [];
  const ecBlocks: Uint8Array[] = [];
  let offset = 0;
  for (let b = 0; b < spec.numBlocks; b++) {
    const blk = dataCodewords.slice(offset, offset + blockLen);
    offset += blockLen;
    dataBlocks.push(blk);
    ecBlocks.push(reedSolomonRemainder(blk, spec.ecCodewordsPerBlock));
  }

  const finalCodewords: number[] = [];
  for (let i = 0; i < blockLen; i++) {
    for (let b = 0; b < spec.numBlocks; b++) {
      finalCodewords.push(dataBlocks[b][i]);
    }
  }
  for (let i = 0; i < spec.ecCodewordsPerBlock; i++) {
    for (let b = 0; b < spec.numBlocks; b++) {
      finalCodewords.push(ecBlocks[b][i]);
    }
  }

  const size = spec.size;
  const modules: boolean[][] = Array.from({ length: size }, () => Array(size).fill(false));
  const isFunction: boolean[][] = Array.from({ length: size }, () => Array(size).fill(false));

  const setFunc = (r: number, c: number, dark: boolean) => {
    if (r < 0 || r >= size || c < 0 || c >= size) return;
    modules[r][c] = dark;
    isFunction[r][c] = true;
  };

  // Finder patterns + separators
  const placeFinder = (r0: number, c0: number) => {
    for (let dr = -1; dr <= 7; dr++) {
      for (let dc = -1; dc <= 7; dc++) {
        const r = r0 + dr;
        const c = c0 + dc;
        if (r < 0 || r >= size || c < 0 || c >= size) continue;
        const inBox = dr >= 0 && dr <= 6 && dc >= 0 && dc <= 6;
        const dark =
          inBox &&
          (dr === 0 || dr === 6 || dc === 0 || dc === 6 || (dr >= 2 && dr <= 4 && dc >= 2 && dc <= 4));
        setFunc(r, c, dark);
      }
    }
  };
  placeFinder(0, 0);
  placeFinder(0, size - 7);
  placeFinder(size - 7, 0);

  // Timing patterns
  for (let i = 8; i < size - 8; i++) {
    setFunc(6, i, i % 2 === 0);
    setFunc(i, 6, i % 2 === 0);
  }

  // Alignment patterns
  const centers = spec.alignmentCenters;
  for (let i = 0; i < centers.length; i++) {
    for (let j = 0; j < centers.length; j++) {
      if (
        (i === 0 && j === 0) ||
        (i === 0 && j === centers.length - 1) ||
        (i === centers.length - 1 && j === 0)
      ) {
        continue;
      }
      const cr = centers[i];
      const cc = centers[j];
      for (let dr = -2; dr <= 2; dr++) {
        for (let dc = -2; dc <= 2; dc++) {
          const dist = Math.max(Math.abs(dr), Math.abs(dc));
          setFunc(cr + dr, cc + dc, dist !== 1);
        }
      }
    }
  }

  // Dark module & reserve format info areas
  setFunc(size - 8, 8, true);
  for (let i = 0; i < 9; i++) {
    if (!isFunction[8][i]) setFunc(8, i, false);
    if (!isFunction[i][8]) setFunc(i, 8, false);
  }
  for (let i = 0; i < 8; i++) {
    if (!isFunction[8][size - 1 - i]) setFunc(8, size - 1 - i, false);
    if (!isFunction[size - 1 - i][8]) setFunc(size - 1 - i, 8, false);
  }

  // Zigzag data bit placement
  const allBits: number[] = [];
  for (const cw of finalCodewords) {
    for (let b = 7; b >= 0; b--) {
      allBits.push((cw >>> b) & 1);
    }
  }

  let bitIdx = 0;
  let upward = true;
  for (let right = size - 1; right >= 1; right -= 2) {
    if (right === 6) right = 5;
    for (let vert = 0; vert < size; vert++) {
      const r = upward ? size - 1 - vert : vert;
      for (let j = 0; j < 2; j++) {
        const c = right - j;
        if (!isFunction[r][c]) {
          const dark = bitIdx < allBits.length ? allBits[bitIdx] === 1 : false;
          bitIdx++;
          // Apply mask pattern 0: (r + c) % 2 === 0
          modules[r][c] = (r + c) % 2 === 0 ? !dark : dark;
        }
      }
    }
    upward = !upward;
  }

  // Format information for ECC Level L (01) + Mask 0 (000) -> data = 0b01000 = 8
  // Precomputed BCH(15,5) masked with 0x5412 for (L, mask 0) = 0x77C4
  const formatBits = 0x77c4;
  const getFmtBit = (i: number) => ((formatBits >>> i) & 1) === 1;

  // Around top-left
  for (let i = 0; i <= 5; i++) modules[8][i] = getFmtBit(i);
  modules[8][7] = getFmtBit(6);
  modules[8][8] = getFmtBit(7);
  modules[7][8] = getFmtBit(8);
  for (let i = 9; i < 15; i++) modules[14 - i][8] = getFmtBit(i);

  // Top-right & bottom-left
  for (let i = 0; i < 8; i++) modules[8][size - 1 - i] = getFmtBit(i);
  for (let i = 8; i < 15; i++) modules[size - 15 + i][8] = getFmtBit(i);

  return modules;
}

/* ============================================================================
   Product Attribute Resolver Matching Sourcewiz Printed PDFs
   (Blank string when empty/zero; "None" only for missing Product ID)
   ============================================================================ */

export function getLabelProductSkuDisplay(p: CatalogProductItem): string {
  const raw = String(p.sku ?? "").trim();
  if (!raw || raw.toLowerCase() === "none") return "None";
  return raw;
}

export function getLabelAttributeValue(p: CatalogProductItem, attr: string): string {
  const fd = p.fullDetails || {};

  const computeSize = (): string => {
    const direct = String(p.sizeCm || p.dimensions || fd.sizeCm || "").trim();
    if (direct) return direct;
    if (p.lengthCm && p.widthCm && p.heightCm) {
      return `${p.lengthCm}X${p.widthCm}X${p.heightCm}`;
    }
    return "";
  };

  switch (attr) {
    case "Product ID":
      return getLabelProductSkuDisplay(p);
    case "Collection Name":
      return String(p.collectionName ?? fd.collectionName ?? "").trim();
    case "Color":
      return String(p.color ?? fd.color ?? "").trim();
    case "Production Technique":
      return String(p.productionTechnique ?? fd.productionTechnique ?? "").trim();
    case "Material":
      return String(p.material ?? fd.material ?? "").trim();
    case "Size (CM)":
      return computeSize();
    case "Product Name":
      return String(p.name ?? fd.productName ?? "").trim();
    case "Assembled/KD":
      return String(p.assembledKd ?? fd.assembledKd ?? "").trim();
    case "Selling Price": {
      const num = Number(p.fobPriceUsd ?? fd.sellingPriceVal ?? 0);
      if (!isNaN(num) && num > 0) {
        const curr = fd.sellingPriceCurrency || "$";
        return `${curr}${num}`;
      }
      return "";
    }
    case "20'ft":
      return String(p.container20ft ?? fd.ft20 ?? fd.container20ft ?? "").trim();
    case "Metal Finish":
      return String(p.metalFinish ?? fd.metalFinish ?? "").trim();
    case "Wood Finish":
      return String(p.woodFinish ?? fd.woodFinish ?? "").trim();
    case "CBM": {
      const cbmNum = Number(p.cbm ?? fd.cbm ?? 0);
      if (!isNaN(cbmNum) && cbmNum > 0) {
        // Trim trailing zeros cleanly like 0.166
        return String(Number(cbmNum.toFixed(3)));
      }
      return "";
    }
    case "Loadability (40'ft HC)":
      return String(p.loadability40hc ?? fd.loadability40ftHc ?? fd.loadability40hc ?? "").trim();
    case "40'ft GP": {
      const gp = Number(p.gp40ft ?? fd.ft40Gp ?? 0);
      return !isNaN(gp) && gp > 0 ? String(gp) : "";
    }
    case "Sampling Time":
      return String(p.samplingTime ?? fd.samplingTime ?? "").trim();
    case "Production Time":
      return String(p.productionTime ?? fd.productionTime ?? "").trim();
    case "MOQ": {
      const moq = Number(p.moq ?? fd.moq ?? 0);
      return !isNaN(moq) && moq > 1 ? String(moq) : fd.moq ? String(fd.moq) : "";
    }
    case "Remarks":
      return String(p.remarks ?? fd.remarks ?? "").trim();
    case "Buyer session notes":
      return String(p.buyerSessionNotes ?? fd.buyerSessionNotes ?? "").trim();
    default:
      return "";
  }
}

/* ============================================================================
   Canvas Drawing Helpers & Multi-Page A4 PDF Builder
   ============================================================================ */

function extractProductImageUrl(p: CatalogProductItem): string {
  let raw = "";
  if (Array.isArray(p.images) && p.images.length > 0) {
    const main = p.images.find((im: any) => im && typeof im === "object" && im.isMain) || p.images[0];
    if (typeof main === "string") raw = main;
    else if (main && typeof main === "object") raw = main.previewUrl || main.url || "";
  }
  if (!raw && typeof p.image === "string") {
    raw = p.image;
  }
  return raw ? getAssetUrl(raw) : "";
}

function loadImageElement(src: string): Promise<HTMLImageElement | null> {
  if (!src) return Promise.resolve(null);
  return new Promise((resolve) => {
    const img = new Image();
    if (!src.startsWith("data:")) {
      img.crossOrigin = "anonymous";
    }
    const timeout = setTimeout(() => resolve(null), 3000);
    img.onload = () => {
      clearTimeout(timeout);
      resolve(img);
    };
    img.onerror = () => {
      clearTimeout(timeout);
      resolve(null);
    };
    img.src = src;
  });
}

function drawQrCode(
  ctx: CanvasRenderingContext2D,
  payload: string,
  x: number,
  y: number,
  sizePt: number
) {
  const matrix = encodeScannableQrMatrix(payload);
  const n = matrix.length;
  const mod = sizePt / n;

  ctx.save();
  ctx.fillStyle = "#FFFFFF";
  ctx.fillRect(x, y, sizePt, sizePt);
  ctx.fillStyle = "#000000";
  for (let r = 0; r < n; r++) {
    for (let c = 0; c < n; c++) {
      if (matrix[r][c]) {
        // Overlap by 0.08pt to eliminate subpixel white hairlines
        ctx.fillRect(x + c * mod, y + r * mod, mod + 0.08, mod + 0.08);
      }
    }
  }
  ctx.restore();
}

function drawDottedLine(
  ctx: CanvasRenderingContext2D,
  x1: number,
  y1: number,
  x2: number,
  y2: number
) {
  ctx.save();
  ctx.strokeStyle = "#111111";
  ctx.lineWidth = 0.85;
  ctx.setLineDash([1.3, 1.9]);
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.stroke();
  ctx.restore();
}

/**
 * Draws deduplicated dotted cut-lines around every populated cell (row, col)
 * so adjacent cells share a single crisp dotted border without double-stroking.
 */
function drawPopulatedCellsDottedGrid(
  ctx: CanvasRenderingContext2D,
  gridLeft: number,
  gridTop: number,
  colW: number,
  rowH: number,
  cols: number,
  cellCount: number
) {
  const occupied = new Set<string>();
  for (let idx = 0; idx < cellCount; idx++) {
    const r = Math.floor(idx / cols);
    const c = idx % cols;
    occupied.add(`${r},${c}`);
  }

  for (let idx = 0; idx < cellCount; idx++) {
    const r = Math.floor(idx / cols);
    const c = idx % cols;
    const x = gridLeft + c * colW;
    const y = gridTop + r * rowH;

    // Always draw top & left edge of occupied cell
    drawDottedLine(ctx, x, y, x + colW, y);
    drawDottedLine(ctx, x, y, x, y + rowH);

    // Draw right edge only if right neighbor is not occupied
    if (!occupied.has(`${r},${c + 1}`)) {
      drawDottedLine(ctx, x + colW, y, x + colW, y + rowH);
    }
    // Draw bottom edge only if bottom neighbor is not occupied
    if (!occupied.has(`${r + 1},${c}`)) {
      drawDottedLine(ctx, x, y + rowH, x + colW, y + rowH);
    }
  }
}

function drawPoweredBySourcewizFooter(
  ctx: CanvasRenderingContext2D,
  cardX: number,
  cardY: number,
  colW: number,
  cardH: number
) {
  const padX = 10;
  const dividerY = cardY + cardH - 22;

  // Thin light-grey horizontal divider
  ctx.save();
  ctx.strokeStyle = "#D4D4D8";
  ctx.lineWidth = 0.65;
  ctx.setLineDash([]);
  ctx.beginPath();
  ctx.moveTo(cardX + padX, dividerY);
  ctx.lineTo(cardX + colW - padX, dividerY);
  ctx.stroke();

  const baselineY = cardY + cardH - 8.5;
  ctx.textAlign = "left";
  ctx.fillStyle = "#4B5563";
  ctx.font = "400 6.8px Inter, Arial, Helvetica, sans-serif";
  const poweredText = "powered by ";
  ctx.fillText(poweredText, cardX + padX, baselineY);
  const pwWidth = ctx.measureText(poweredText).width;

  // Green rounded square Sourcewiz icon badge
  const iconX = cardX + padX + pwWidth + 1.5;
  const iconY = baselineY - 7.2;
  const iconS = 8.6;
  ctx.fillStyle = "#2E7D5B";
  ctx.beginPath();
  ctx.roundRect(iconX, iconY, iconS, iconS, 2);
  ctx.fill();

  // White twin diagonal arrows/bolt inside badge
  ctx.strokeStyle = "#FFFFFF";
  ctx.lineWidth = 1.1;
  ctx.beginPath();
  ctx.moveTo(iconX + 2.4, iconY + 4.8);
  ctx.lineTo(iconX + 4.5, iconY + 2.5);
  ctx.moveTo(iconX + 4.1, iconY + 6.3);
  ctx.lineTo(iconX + 6.2, iconY + 4.0);
  ctx.stroke();

  // Bold "Sourcewiz" text
  ctx.fillStyle = "#000000";
  ctx.font = "700 8px Inter, Arial, Helvetica, sans-serif";
  ctx.fillText("Sourcewiz", iconX + iconS + 2.5, baselineY);
  ctx.restore();
}

function truncateTextToWidth(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string {
  if (!text) return "";
  if (ctx.measureText(text).width <= maxWidth) return text;
  let trimmed = text;
  while (trimmed.length > 1 && ctx.measureText(trimmed + "…").width > maxWidth) {
    trimmed = trimmed.slice(0, -1);
  }
  return trimmed + "…";
}

function dataUrlToUint8Array(dataUrl: string): Uint8Array {
  const base64 = dataUrl.split(",")[1] || "";
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

function buildMultiPageJpegPdf(
  pages: Array<{ jpegBytes: Uint8Array; widthPx: number; heightPx: number }>
): Blob {
  const encoder = new TextEncoder();
  const chunks: Uint8Array[] = [];
  let offset = 0;
  const pushStr = (s: string) => {
    const b = encoder.encode(s);
    chunks.push(b);
    offset += b.length;
  };
  const pushBytes = (b: Uint8Array) => {
    chunks.push(b);
    offset += b.length;
  };

  pushStr("%PDF-1.4\n%\xFF\xFF\xFF\xFF\n");

  const totalObjs = 2 + pages.length * 3;
  const offsets: number[] = new Array(totalObjs + 1).fill(0);

  offsets[1] = offset;
  pushStr("1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n");

  const pageRefs = pages.map((_, idx) => `${5 + idx * 3} 0 R`).join(" ");
  offsets[2] = offset;
  pushStr(`2 0 obj\n<< /Type /Pages /Kids [ ${pageRefs} ] /Count ${pages.length} >>\nendobj\n`);

  const pageW = 595.28;
  const pageH = 841.89;

  pages.forEach((pg, idx) => {
    const imgObj = 3 + idx * 3;
    const contentObj = 4 + idx * 3;
    const pageObj = 5 + idx * 3;

    offsets[imgObj] = offset;
    pushStr(
      `${imgObj} 0 obj\n<< /Type /XObject /Subtype /Image /Width ${pg.widthPx} /Height ${pg.heightPx} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${pg.jpegBytes.length} >>\nstream\n`
    );
    pushBytes(pg.jpegBytes);
    pushStr("\nendstream\nendobj\n");

    const contentStream = `q ${pageW.toFixed(2)} 0 0 ${pageH.toFixed(2)} 0 0 cm /Im0 Do Q`;
    offsets[contentObj] = offset;
    pushStr(
      `${contentObj} 0 obj\n<< /Length ${contentStream.length} >>\nstream\n${contentStream}\nendstream\nendobj\n`
    );

    offsets[pageObj] = offset;
    pushStr(
      `${pageObj} 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pageW.toFixed(
        2
      )} ${pageH.toFixed(
        2
      )}] /Resources << /XObject << /Im0 ${imgObj} 0 R >> >> /Contents ${contentObj} 0 R >>\nendobj\n`
    );
  });

  const xrefStart = offset;
  pushStr(`xref\n0 ${totalObjs + 1}\n0000000000 65535 f \n`);
  for (let i = 1; i <= totalObjs; i++) {
    pushStr(`${String(offsets[i]).padStart(10, "0")} 00000 n \n`);
  }
  pushStr(`trailer\n<< /Size ${totalObjs + 1} /Root 1 0 R >>\nstartxref\n${xrefStart}\n%%EOF`);

  return new Blob(chunks as BlobPart[], { type: "application/pdf" });
}

/* ============================================================================
   Main Generator: Builds & Downloads the Exact Sourcewiz A4 Label PDF
   ============================================================================ */

export interface GenerateLabelsOptions {
  format: SourcewizLabelFormat;
  attributes?: string[];
  companyName?: string;
  fileName?: string;
}

export async function generateAndDownloadSourcewizLabelsPdf(
  products: CatalogProductItem[],
  options: GenerateLabelsOptions
): Promise<void> {
  if (!products || products.length === 0) return;

  const { format, companyName = "Laxmi Ideal Interiors" } = options;
  const chosenAttrs = (
    options.attributes && options.attributes.length > 0
      ? options.attributes
      : format === "details_qr"
      ? DEFAULT_DETAILS_QR_LABEL_ATTRS
      : format === "image_details_qr"
      ? DEFAULT_IMAGE_DETAILS_QR_LABEL_ATTRS
      : []
  ).slice(0, 9);

  // High-resolution 3x scale over standard A4 points (595.28 x 841.89 pt -> 1786 x 2526 px)
  const A4_W = 595.28;
  const A4_H = 841.89;
  const SCALE = 3;
  const widthPx = Math.round(A4_W * SCALE);
  const heightPx = Math.round(A4_H * SCALE);

  const pages: Array<{ jpegBytes: Uint8Array; widthPx: number; heightPx: number }> = [];
  const origin =
    typeof window !== "undefined" && window.location?.origin
      ? window.location.origin
      : "https://app.sourcewiz.com";

  const drawPageTopHeader = (ctx: CanvasRenderingContext2D) => {
    ctx.save();
    ctx.fillStyle = "#000000";
    ctx.font = "400 13.5px Arial, Helvetica, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText("Download Sourcewiz Mobile app to scan QR code", A4_W / 2, 21.5);
    ctx.restore();
  };

  if (format === "only_qr") {
    /* ------------------------------------------------------------------------
       FORMAT 1: ONLY QR CODE & ID (Matches qr_pdf_vH5vd.pdf 100%)
       8 columns across A4, dotted cut-lines around occupied cells, bold ID + QR
       ------------------------------------------------------------------------ */
    const cols = 8;
    const rows = 10;
    const perPage = cols * rows;
    const gridLeft = 33;
    const gridTop = 26;
    const colW = 62.7; // 8 * 62.7 = 501.6 pt
    const rowH = 74;

    for (let start = 0; start < products.length; start += perPage) {
      const slice = products.slice(start, start + perPage);
      const canvas = document.createElement("canvas");
      canvas.width = widthPx;
      canvas.height = heightPx;
      const ctx = canvas.getContext("2d")!;
      ctx.scale(SCALE, SCALE);

      ctx.fillStyle = "#FFFFFF";
      ctx.fillRect(0, 0, A4_W, A4_H);

      drawPageTopHeader(ctx);

      slice.forEach((p, idx) => {
        const c = idx % cols;
        const r = Math.floor(idx / cols);
        const x = gridLeft + c * colW;
        const y = gridTop + r * rowH;

        const skuDisplay = getLabelProductSkuDisplay(p);
        const qrTarget = `${origin}/admin/sourcewiz/products/${encodeURIComponent(
          String(p.sku || p.id)
        )}`;

        // Centered bold Product ID at top of cell
        ctx.save();
        ctx.fillStyle = "#000000";
        ctx.font = "700 7.4px Inter, Arial, Helvetica, sans-serif";
        ctx.textAlign = "center";
        ctx.fillText(truncateTextToWidth(ctx, skuDisplay, colW - 8), x + colW / 2, y + 11.5);
        ctx.restore();

        // Crisp square QR code centered below ID
        const qrSize = 49.5;
        drawQrCode(ctx, qrTarget, x + (colW - qrSize) / 2, y + 16.5, qrSize);
      });

      drawPopulatedCellsDottedGrid(ctx, gridLeft, gridTop, colW, rowH, cols, slice.length);

      const jpegUrl = canvas.toDataURL("image/jpeg", 0.95);
      pages.push({
        jpegBytes: dataUrlToUint8Array(jpegUrl),
        widthPx,
        heightPx,
      });
    }
  } else {
    /* ------------------------------------------------------------------------
       FORMAT 2 (image_details_qr -> Lable.pdf) & FORMAT 3 (details_qr -> lable2.pdf)
       2 columns across A4, dotted cut-lines, Laxmi Ideal Interiors, QR top-right,
       Product ID + chosen attributes aligned in 2 clean columns, Sourcewiz footer
       ------------------------------------------------------------------------ */
    const isWithImage = format === "image_details_qr";
    const cols = 2;
    const gridLeft = 33;
    const gridTop = 26;
    const colW = 240; // 3.33 inches per label card (exact Sourcewiz 3.34 inch width)

    const topSectionH = isWithImage ? 108 : 102;
    const rowStep = isWithImage ? 24 : 23;
    const totalAttrRows = 1 + chosenAttrs.length; // Product ID + up to 9 attributes
    const footerH = 26;
    const computedCardH = topSectionH + 14 + totalAttrRows * rowStep + footerH;

    // Fit 3 rows (6 cards/page) when height permits (<= 5 attributes), else 2 rows (4 cards/page)
    const availableH = A4_H - gridTop - 22;
    const rowsPerPage = Math.max(1, Math.min(3, Math.floor(availableH / computedCardH)));
    const cardH = Math.max(computedCardH, rowsPerPage === 2 ? 386 : 260);
    const perPage = cols * rowsPerPage;

    // Preload images for image_details_qr
    const imageCache = new Map<string, HTMLImageElement | null>();
    if (isWithImage) {
      await Promise.all(
        products.map(async (p) => {
          const url = extractProductImageUrl(p);
          if (url && !imageCache.has(url)) {
            const loaded = await loadImageElement(url);
            imageCache.set(url, loaded);
          }
        })
      );
    }

    for (let start = 0; start < products.length; start += perPage) {
      const slice = products.slice(start, start + perPage);
      const canvas = document.createElement("canvas");
      canvas.width = widthPx;
      canvas.height = heightPx;
      const ctx = canvas.getContext("2d")!;
      ctx.scale(SCALE, SCALE);

      ctx.fillStyle = "#FFFFFF";
      ctx.fillRect(0, 0, A4_W, A4_H);

      drawPageTopHeader(ctx);

      for (let idx = 0; idx < slice.length; idx++) {
        const p = slice[idx];
        const c = idx % cols;
        const r = Math.floor(idx / cols);
        const cardX = gridLeft + c * colW;
        const cardY = gridTop + r * cardH;
        const padX = 10;

        const skuDisplay = getLabelProductSkuDisplay(p);
        const qrTarget = `${origin}/admin/sourcewiz/products/${encodeURIComponent(
          String(p.sku || p.id)
        )}`;

        // 1. Company Name (Top-Left)
        ctx.save();
        ctx.textAlign = "left";
        ctx.fillStyle = "#000000";
        ctx.font = "700 11.5px Inter, Arial, Helvetica, sans-serif";
        ctx.fillText(truncateTextToWidth(ctx, companyName, 122), cardX + padX, cardY + 19.5);
        ctx.restore();

        // 2. Left Sub-Block: Framed Product Photo (Format 2) OR Scan Helper Text (Format 3)
        if (isWithImage) {
          const boxX = cardX + padX;
          const boxY = cardY + 32;
          const boxS = 62;

          ctx.save();
          ctx.fillStyle = "#FFFFFF";
          ctx.fillRect(boxX, boxY, boxS, boxS);
          ctx.strokeStyle = "#ECECEC";
          ctx.lineWidth = 0.8;
          ctx.strokeRect(boxX, boxY, boxS, boxS);

          const imgUrl = extractProductImageUrl(p);
          const loadedImg = imgUrl ? imageCache.get(imgUrl) : null;
          if (loadedImg && loadedImg.width > 0 && loadedImg.height > 0) {
            const inner = boxS - 6;
            const scale = Math.min(inner / loadedImg.width, inner / loadedImg.height);
            const dw = loadedImg.width * scale;
            const dh = loadedImg.height * scale;
            ctx.drawImage(
              loadedImg,
              boxX + (boxS - dw) / 2,
              boxY + (boxS - dh) / 2,
              dw,
              dh
            );
          }
          ctx.restore();
        } else {
          ctx.save();
          ctx.textAlign = "left";
          ctx.fillStyle = "#6B7280";
          ctx.font = "400 7.8px Inter, Arial, Helvetica, sans-serif";
          ctx.fillText("Scan the QR code to view more", cardX + padX, cardY + 39);
          ctx.fillText("product details", cardX + padX, cardY + 49.5);
          ctx.restore();
        }

        // 3. Top-Right QR Code
        const qrSize = isWithImage ? 90 : 88;
        const qrX = cardX + colW - padX - qrSize;
        const qrY = cardY + 9;
        drawQrCode(ctx, qrTarget, qrX, qrY, qrSize);

        // 4. Thin Light-Grey Divider Below Top Block
        const topDividerY = cardY + topSectionH;
        ctx.save();
        ctx.strokeStyle = "#D4D4D8";
        ctx.lineWidth = 0.65;
        ctx.setLineDash([]);
        ctx.beginPath();
        ctx.moveTo(cardX + padX, topDividerY);
        ctx.lineTo(cardX + colW - padX, topDividerY);
        ctx.stroke();
        ctx.restore();

        // 5. Attribute Rows: Product ID + Selected Attributes
        const rowsToDraw: Array<{ label: string; value: string }> = [
          { label: "Product ID", value: skuDisplay },
          ...chosenAttrs.map((attr) => ({
            label: attr,
            value: getLabelAttributeValue(p, attr),
          })),
        ];

        const labelColX = cardX + padX;
        const valueColX = cardX + 124; // Aligned cleanly in second column under QR code
        const maxLabelW = 108;
        const maxValueW = colW - 124 - padX;
        const firstRowY = topDividerY + 21;

        rowsToDraw.forEach((row, rIdx) => {
          const ry = firstRowY + rIdx * rowStep;

          // Left Muted Attribute Label
          ctx.save();
          ctx.textAlign = "left";
          ctx.fillStyle = "#666666";
          ctx.font = "400 8.6px Inter, Arial, Helvetica, sans-serif";
          ctx.fillText(truncateTextToWidth(ctx, row.label, maxLabelW), labelColX, ry);

          // Right Bold Black Value (Blank if empty!)
          if (row.value) {
            ctx.fillStyle = "#111111";
            ctx.font = "700 8.6px Inter, Arial, Helvetica, sans-serif";
            ctx.fillText(truncateTextToWidth(ctx, row.value, maxValueW), valueColX, ry);
          }
          ctx.restore();
        });

        // 6. Bottom Divider + "powered by Sourcewiz" Footer
        drawPoweredBySourcewizFooter(ctx, cardX, cardY, colW, cardH);
      }

      // Draw crisp black dotted cut-lines around occupied cards
      drawPopulatedCellsDottedGrid(ctx, gridLeft, gridTop, colW, cardH, cols, slice.length);

      const jpegUrl = canvas.toDataURL("image/jpeg", 0.95);
      pages.push({
        jpegBytes: dataUrlToUint8Array(jpegUrl),
        widthPx,
        heightPx,
      });
    }
  }

  const pdfBlob = buildMultiPageJpegPdf(pages);
  const blobUrl = URL.createObjectURL(pdfBlob);
  const defaultFileName =
    format === "only_qr"
      ? "qr_codes_labels.pdf"
      : format === "image_details_qr"
      ? "product_image_details_labels.pdf"
      : "product_details_labels.pdf";

  const link = document.createElement("a");
  link.href = blobUrl;
  link.download = options.fileName || defaultFileName;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(blobUrl), 8000);
}
