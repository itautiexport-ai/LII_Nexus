import React, { useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import * as XLSX from "xlsx";
import { axiosInstance } from "../../../services/api/axiosInstance";
import { useModuleCrudPermissions } from "../../auth/hooks/usePermissions";
import { getAssetUrl } from "../../../shared/utils/urlHelper";
import SourcewizBulkUploadPanel from "../components/SourcewizBulkUploadPanel";
import {
  CATALOGUE_PRODUCTS_UPDATED_EVENT,
  deleteCatalogueProductsEverywhere,
  fetchCatalogueProductsFromDb,
  persistCatalogueProductsEverywhere,
  readCachedCatalogueProducts,
} from "../api/catalogueProductsApi";
import { CatalogProductItem } from "../utils/pptxExport";
import {
  DEFAULT_DETAILS_QR_LABEL_ATTRS,
  DEFAULT_IMAGE_DETAILS_QR_LABEL_ATTRS,
  encodeScannableQrMatrix,
  generateAndDownloadSourcewizLabelsPdf,
  getLabelAttributeValue,
  getLabelProductSkuDisplay,
} from "../utils/labelPdfGenerator";
import { DEFAULT_SOURCEWIZ_PRODUCTS } from "./SourcewizProductsPage";

const FALLBACK_IMG =
  "https://images.unsplash.com/photo-1555041469-a586c61ea9bc?w=600&auto=format&fit=crop&q=80";

function extractProductGalleryUrls(product: CatalogProductItem | null | undefined): string[] {
  if (!product) return [FALLBACK_IMG];
  const urls: string[] = [];
  const pushUrl = (raw: any) => {
    const u =
      typeof raw === "string"
        ? raw.trim()
        : raw && typeof raw === "object"
        ? String(raw.previewUrl || raw.url || "").trim()
        : "";
    if (u && !urls.includes(u)) {
      urls.push(u);
    }
  };

  if (Array.isArray(product.images)) {
    product.images.forEach(pushUrl);
  }
  pushUrl(product.image);
  if (product.finishImage) {
    pushUrl(product.finishImage);
  }

  return urls.length > 0 ? urls : [FALLBACK_IMG];
}

async function downloadImageAsset(url: string, filenameBase: string): Promise<boolean> {
  if (!url) return false;
  const triggerAnchor = (href: string, ext = "jpg") => {
    const a = document.createElement("a");
    a.href = href;
    a.download = `${filenameBase}.${ext}`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  };

  if (url.startsWith("data:image/")) {
    const match = url.match(/^data:image\/([a-zA-Z0-9+]+);/);
    const ext = match?.[1] === "jpeg" ? "jpg" : match?.[1] || "png";
    triggerAnchor(url, ext);
    return true;
  }

  try {
    const resp = await fetch(url, { mode: "cors" });
    if (resp.ok) {
      const blob = await resp.blob();
      const mimeExt = blob.type.split("/")[1]?.replace("jpeg", "jpg") || "jpg";
      const objUrl = URL.createObjectURL(blob);
      triggerAnchor(objUrl, mimeExt);
      setTimeout(() => URL.revokeObjectURL(objUrl), 6000);
      return true;
    }
  } catch {
    // Fallback to canvas export
  }

  const loaded = await loadImageForCanvas(url);
  if (loaded) {
    try {
      const canvas = document.createElement("canvas");
      canvas.width = loaded.naturalWidth || loaded.width || 800;
      canvas.height = loaded.naturalHeight || loaded.height || 800;
      const ctx = canvas.getContext("2d");
      if (ctx) {
        ctx.fillStyle = "#FFFFFF";
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.drawImage(loaded, 0, 0);
        const dataUrl = canvas.toDataURL("image/jpeg", 0.94);
        triggerAnchor(dataUrl, "jpg");
        return true;
      }
    } catch {
      // ignore tainted canvas
    }
  }

  window.open(url, "_blank", "noopener,noreferrer");
  return true;
}

function formatProductDate(dateStr?: string, defaultFallback = "Dec 14, 26"): string {
  if (!dateStr) return defaultFallback;
  try {
    const d = new Date(dateStr);
    if (isNaN(d.getTime())) return defaultFallback;
    const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
    const month = months[d.getMonth()];
    const day = String(d.getDate()).padStart(2, "0");
    const year = String(d.getFullYear()).slice(-2);
    return `${month} ${day}, ${year}`;
  } catch {
    return defaultFallback;
  }
}

function parseDimensions(product: CatalogProductItem): { l: string; w: string; h: string } {
  if (
    product.lengthCm !== undefined &&
    product.lengthCm !== null &&
    product.widthCm !== undefined &&
    product.widthCm !== null &&
    product.heightCm !== undefined &&
    product.heightCm !== null
  ) {
    return {
      l: String(product.lengthCm),
      w: String(product.widthCm),
      h: String(product.heightCm),
    };
  }
  const raw = String(product.sizeCm || product.dimensions || "");
  const nums = raw.match(/\d+(\.\d+)?/g);
  if (nums && nums.length >= 3) {
    return { l: nums[0], w: nums[1], h: nums[2] };
  }
  return {
    l: product.lengthCm != null ? String(product.lengthCm) : "",
    w: product.widthCm != null ? String(product.widthCm) : "",
    h: product.heightCm != null ? String(product.heightCm) : "",
  };
}

async function uploadSinglePhoto(file: File): Promise<string> {
  try {
    const fd = new FormData();
    fd.append("file", file);
    const res = await axiosInstance.post("/upload", fd, {
      headers: { "Content-Type": "multipart/form-data" },
    });
    const rawUrl = res.data?.data?.fileUrl || "";
    if (rawUrl) return getAssetUrl(rawUrl);
  } catch {
    // Fallback to Data URL
  }
  return new Promise((resolve) => {
    const reader = new FileReader();
    reader.onload = () => resolve(typeof reader.result === "string" ? reader.result : "");
    reader.onerror = () => resolve("");
    reader.readAsDataURL(file);
  });
}

/**
 * Deterministic 21x21 QR-style matrix SVG generator for offline-safe printable product labels.
 */
function buildQrMatrix(payload: string): boolean[][] {
  const size = 21;
  const grid: boolean[][] = Array.from({ length: size }, () => Array(size).fill(false));
  const reserved: boolean[][] = Array.from({ length: size }, () => Array(size).fill(false));

  const placeFinder = (row0: number, col0: number) => {
    for (let r = -1; r <= 7; r++) {
      for (let c = -1; c <= 7; c++) {
        const rr = row0 + r;
        const cc = col0 + c;
        if (rr < 0 || rr >= size || cc < 0 || cc >= size) continue;
        reserved[rr][cc] = true;
        if (r >= 0 && r <= 6 && c >= 0 && c <= 6) {
          const isOuter = r === 0 || r === 6 || c === 0 || c === 6;
          const isInner = r >= 2 && r <= 4 && c >= 2 && c <= 4;
          grid[rr][cc] = isOuter || isInner;
        } else {
          grid[rr][cc] = false;
        }
      }
    }
  };

  placeFinder(0, 0);
  placeFinder(0, size - 7);
  placeFinder(size - 7, 0);

  // Timing patterns
  for (let i = 8; i < size - 8; i++) {
    reserved[6][i] = true;
    reserved[i][6] = true;
    grid[6][i] = i % 2 === 0;
    grid[i][6] = i % 2 === 0;
  }

  // Deterministic hash stream from payload
  let seed = 2166136261;
  const text = payload || "LII-PRODUCT";
  for (let i = 0; i < text.length; i++) {
    seed ^= text.charCodeAt(i);
    seed = Math.imul(seed, 16777619);
  }

  let state = seed >>> 0 || 1;
  const nextBit = (idx: number) => {
    const ch = text.charCodeAt(idx % text.length);
    state ^= state << 13;
    state ^= state >>> 17;
    state ^= state << 5;
    return (((state >>> 0) ^ ch) & 1) === 1;
  };

  let bitIdx = 0;
  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      if (!reserved[r][c]) {
        grid[r][c] = nextBit(bitIdx++);
      }
    }
  }

  return grid;
}

function renderQrSvgMarkup(payload: string, pxSize = 76): string {
  const matrix = encodeScannableQrMatrix(payload);
  const n = matrix.length;
  const cell = pxSize / n;
  let rects = "";
  for (let r = 0; r < n; r++) {
    for (let c = 0; c < n; c++) {
      if (matrix[r][c]) {
        rects += `<rect x="${(c * cell).toFixed(2)}" y="${(r * cell).toFixed(2)}" width="${(
          cell + 0.15
        ).toFixed(2)}" height="${(cell + 0.15).toFixed(2)}" fill="#000000" />`;
      }
    }
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${pxSize}" height="${pxSize}" viewBox="0 0 ${pxSize} ${pxSize}" shape-rendering="crispEdges"><rect width="${pxSize}" height="${pxSize}" fill="#ffffff"/>${rects}</svg>`;
}

type LabelFormatType = "only_qr" | "details_qr" | "image_details_qr";

const LABEL_ATTRIBUTES_GRID: string[] = [
  "Collection Name",
  "Color",
  "Production Technique",
  "Material",
  "Size (CM)",
  "Product Name",
  "Assembled/KD",
  "Selling Price",
  "20'ft",
  "Metal Finish",
  "Wood Finish",
  "CBM",
  "Loadability (40'ft HC)",
  "40'ft GP",
  "Sampling Time",
  "Production Time",
  "MOQ",
  "Remarks",
  "Buyer session notes",
];

const DEFAULT_IMAGE_DETAILS_ATTRS: string[] = DEFAULT_IMAGE_DETAILS_QR_LABEL_ATTRS;

// Exact 26 attributes shown in Sourcewiz "Select attributes you wish to edit"
const EDITABLE_26_ATTRIBUTES: string[] = [
  "Collection Name",
  "Color",
  "Production Technique",
  "Material",
  "Size (CM)",
  "Product Name",
  "Assembled/KD",
  "Selling Price",
  "20'ft",
  "Metal Finish",
  "Wood Finish",
  "CBM",
  "Loadability (40'ft HC)",
  "40'ft GP",
  "Theme",
  "Season",
  "Product Cost",
  "Search keywords",
  "Vendor Name",
  "Price from Vendor",
  "Exclusive For",
  "Sampling Time",
  "Production Time",
  "MOQ",
  "Remarks",
  "Buyer session notes",
];

const TEXTAREA_EDIT_ATTRS = new Set(["Collection Name", "Remarks", "Buyer session notes"]);
const CHIP_TAG_EDIT_ATTRS = new Set(["Color", "Search keywords"]);

export interface ExcelExportTemplate {
  id: string;
  name: string;
  attributes: string[];
  isBuiltIn?: boolean;
  createdAt?: string;
}

const EXCEL_TEMPLATES_STORAGE_KEY = "lii_sourcewiz_excel_templates_v1";
const ACTIVE_EXCEL_TEMPLATE_KEY = "lii_sourcewiz_active_excel_template_v1";
const DEFAULT_EXCEL_TEMPLATE_KEY = "lii_sourcewiz_default_excel_template_v1";

const ALL_EXPORT_TEMPLATE_ATTRIBUTES: string[] = [
  "Image",
  "Product ID",
  "Variant ID",
  "Category",
  "Sub Category",
  "Buyer Code",
  "Collection Name",
  "Color",
  "Production Technique",
  "Material",
  "Size (CM)",
  "Product Name",
  "Assembled/KD",
  "Selling Price",
  "Theme",
  "Season",
  "Product Cost",
  "Search keywords",
  "Vendor Name",
  "Price from Vendor",
  "Sampling Time",
  "Production Time",
  "MOQ",
  "Remarks",
  "Exclusive For",
  "20'ft",
  "Metal Finish",
  "Wood Finish",
  "CBM",
  "Loadability (40'ft HC)",
  "40'ft GP",
  "Buyer session notes",
];

const BUILT_IN_SW_ALL_DETAILS_TEMPLATE: ExcelExportTemplate = {
  id: "sw_all_details",
  name: "SW - All Details",
  attributes: ALL_EXPORT_TEMPLATE_ATTRIBUTES,
  isBuiltIn: true,
};

function getExportCellValueForAttribute(p: CatalogProductItem, attr: string): string | number {
  const fd = p.fullDetails || {};
  const dims = parseDimensions(p);
  const computedSize =
    p.sizeCm ||
    p.dimensions ||
    fd.sizeCm ||
    (dims.l && dims.w && dims.h ? `${dims.l}X${dims.w}X${dims.h}` : "");

  switch (attr) {
    case "Image": {
      const urls = extractProductGalleryUrls(p);
      const first = urls[0] || "";
      return first === FALLBACK_IMG && !p.image && (!p.images || p.images.length === 0) ? "" : first;
    }
    case "Product ID":
      return p.sku || p.id || "";
    case "Variant ID":
      return Array.isArray(fd.variants) && fd.variants.length > 0
        ? fd.variants.map((v: any) => v.sku).filter(Boolean).join(", ")
        : "";
    case "Category":
      return p.category ?? fd.category ?? "";
    case "Sub Category":
      return p.subCategory ?? fd.subCategory ?? "";
    case "Buyer Code":
      return p.buyerCode ?? fd.buyerCode ?? "";
    case "Collection Name":
      return p.collectionName ?? fd.collectionName ?? "";
    case "Color":
      return p.color ?? fd.color ?? "";
    case "Production Technique":
      return p.productionTechnique ?? fd.productionTechnique ?? "";
    case "Material":
      return p.material ?? fd.material ?? "";
    case "Size (CM)":
      return computedSize;
    case "Product Name":
      return p.name ?? fd.productName ?? "";
    case "Assembled/KD":
      return p.assembledKd ?? fd.assembledKd ?? "";
    case "Selling Price":
      return p.fobPriceUsd != null && Number(p.fobPriceUsd) > 0
        ? Number(p.fobPriceUsd)
        : fd.sellingPriceVal ?? "";
    case "Theme":
      return p.theme ?? fd.theme ?? "";
    case "Season":
      return p.season ?? fd.season ?? "";
    case "Product Cost":
      return p.productCost ?? fd.internalCostPriceVal ?? fd.costPriceVal ?? "";
    case "Search keywords":
      return p.searchKeywords ?? fd.searchKeywords ?? "";
    case "Vendor Name":
      return p.vendorName ?? fd.vendorName ?? "";
    case "Price from Vendor":
      return p.priceFromVendor ?? fd.priceFromVendorVal ?? "";
    case "Sampling Time":
      return p.samplingTime ?? fd.samplingTime ?? "";
    case "Production Time":
      return p.productionTime ?? fd.productionTime ?? fd.leadTimeDays ?? "";
    case "MOQ":
      return p.moq != null && Number(p.moq) > 0 ? Number(p.moq) : fd.moq ?? "";
    case "Remarks":
      return p.remarks ?? fd.remarks ?? p.description ?? "";
    case "Exclusive For":
      return p.exclusiveFor ?? fd.exclusiveFor ?? "";
    case "20'ft":
      return p.container20ft ?? fd.ft20 ?? fd.container20ft ?? "";
    case "Metal Finish":
      return p.metalFinish ?? fd.metalFinish ?? "";
    case "Wood Finish":
      return p.woodFinish ?? fd.woodFinish ?? "";
    case "CBM":
      return p.cbm != null && Number(p.cbm) > 0 ? Number(p.cbm) : fd.cbm ?? "";
    case "Loadability (40'ft HC)":
      return p.loadability40hc ?? fd.loadability40ftHc ?? fd.loadability40hc ?? "";
    case "40'ft GP":
      return p.gp40ft != null && Number(p.gp40ft) > 0 ? Number(p.gp40ft) : fd.gp40ft ?? "";
    case "Buyer session notes":
      return p.buyerSessionNotes ?? fd.buyerSessionNotes ?? "";
    default:
      return "";
  }
}

function buildMultiPageJpegPdf(pages: Array<{ jpegBytes: Uint8Array; widthPx: number; heightPx: number }>): Blob {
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

  // 1: Catalog
  offsets[1] = offset;
  pushStr("1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n");

  // 2: Pages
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
      `${pageObj} 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pageW.toFixed(2)} ${pageH.toFixed(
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

function dataUrlToUint8Array(dataUrl: string): Uint8Array {
  const base64 = dataUrl.split(",")[1] || "";
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

function loadImageForCanvas(src: string): Promise<HTMLImageElement | null> {
  if (!src) return Promise.resolve(null);
  return new Promise((resolve) => {
    const img = new Image();
    if (!src.startsWith("data:")) {
      img.crossOrigin = "anonymous";
    }
    const timer = setTimeout(() => resolve(null), 2500);
    img.onload = () => {
      clearTimeout(timer);
      resolve(img);
    };
    img.onerror = () => {
      clearTimeout(timer);
      resolve(null);
    };
    img.src = src;
  });
}

function drawQrOnCanvas(
  ctx: CanvasRenderingContext2D,
  payload: string,
  x: number,
  y: number,
  pxSize: number
) {
  const matrix = buildQrMatrix(payload);
  const n = matrix.length;
  const cell = pxSize / n;
  ctx.fillStyle = "#FFFFFF";
  ctx.fillRect(x, y, pxSize, pxSize);
  ctx.fillStyle = "#111827";
  for (let r = 0; r < n; r++) {
    for (let c = 0; c < n; c++) {
      if (matrix[r][c]) {
        ctx.fillRect(x + c * cell, y + r * cell, Math.ceil(cell), Math.ceil(cell));
      }
    }
  }
}

function resolveProductLabelAttribute(p: CatalogProductItem, attr: string): string {
  const dims = parseDimensions(p);
  const dimText =
    dims.l && dims.w && dims.h
      ? `${dims.l} x ${dims.w} x ${dims.h} cm`
      : p.sizeCm || p.dimensions || "—";
  const fd = p.fullDetails || {};

  switch (attr) {
    case "Collection Name":
      return p.collectionName || fd.collectionName || "—";
    case "Color":
      return p.color || fd.color || p.woodFinish || "—";
    case "Production Technique":
      return p.productionTechnique || fd.productionTechnique || "Handcrafted";
    case "Material":
      return p.material || fd.material || "—";
    case "Size (CM)":
      return dimText;
    case "Product Name":
      return p.name || fd.productName || "—";
    case "Assembled/KD":
      return p.assembledKd || fd.assembledKd || "KD";
    case "Selling Price":
      return p.fobPriceUsd != null ? `$${Number(p.fobPriceUsd).toFixed(2)}` : "—";
    case "20'ft":
      return p.container20ft || fd.ft20 || fd.container20ft
        ? String(p.container20ft || fd.ft20 || fd.container20ft)
        : p.cbm && Number(p.cbm) > 0
        ? `${Math.floor(28 / Number(p.cbm))} Pcs`
        : "—";
    case "Metal Finish":
      return p.metalFinish || fd.metalFinish || "—";
    case "Wood Finish":
      return p.woodFinish || fd.woodFinish || "—";
    case "CBM":
      return p.cbm != null ? `${Number(p.cbm).toFixed(3)} m³` : "—";
    case "Loadability (40'ft HC)":
      return p.loadability40hc || fd.loadability40ftHc || fd.loadability40hc
        ? String(p.loadability40hc || fd.loadability40ftHc || fd.loadability40hc)
        : p.cbm && Number(p.cbm) > 0
        ? `${Math.floor(68 / Number(p.cbm))} Pcs`
        : "—";
    case "40'ft GP":
      return p.gp40ft
        ? `${p.gp40ft} Pcs`
        : p.cbm && Number(p.cbm) > 0
        ? `${Math.floor(58 / Number(p.cbm))} Pcs`
        : "—";
    case "Sampling Time":
      return p.samplingTime || fd.samplingTime || "14–21 Days";
    case "Production Time":
      return p.productionTime || fd.productionTime || fd.leadTimeDays || "45–60 Days";
    case "MOQ":
      return p.moq ? `${p.moq} Pcs` : "—";
    case "Remarks":
      return p.remarks || fd.remarks || p.description || "—";
    case "Buyer session notes":
      return p.buyerSessionNotes || fd.buyerSessionNotes || "—";
    default:
      return "—";
  }
}

interface EditableTableRow {
  id: string;
  sku: string;
  buyerCode: string;
  name: string;
  category: string;
  subCategory: string;
  collectionName: string;
  l: string;
  w: string;
  h: string;
  cbm: string;
  material: string;
  woodFinish: string;
  metalFinish: string;
  fobPriceUsd: string;
  moq: string;
  description: string;
  image: string;
  finishImage: string;
}

export default function SourcewizManageProductsPage() {
  const navigate = useNavigate();
  const { canEdit: canEditGallery, canDelete: canDeleteGallery } =
    useModuleCrudPermissions("Laxmi Gallery");
  const [products, setProducts] = useState<CatalogProductItem[]>([]);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);

  // Quick-View Product Details Popup State
  const [quickViewProductId, setQuickViewProductId] = useState<string | null>(null);
  const [quickViewImgIdx, setQuickViewImgIdx] = useState(0);
  const [quickViewDeleteConfirm, setQuickViewDeleteConfirm] = useState(false);
  const [quickViewShareCopied, setQuickViewShareCopied] = useState(false);
  const [isDownloadingProductImg, setIsDownloadingProductImg] = useState(false);

  // Search & Filter states
  const [searchQuery, setSearchQuery] = useState("");
  const [isSmartSearchOpen, setIsSmartSearchOpen] = useState(false);
  const [smartPriceMin, setSmartPriceMin] = useState("");
  const [smartPriceMax, setSmartPriceMax] = useState("");
  const [smartKeywords, setSmartKeywords] = useState("");

  const [categoryFilter, setCategoryFilter] = useState("All");
  const [subCategoryFilter, setSubCategoryFilter] = useState("All");
  const [collectionFilter, setCollectionFilter] = useState("All");
  const [materialFilter, setMaterialFilter] = useState("All");
  const [stockFilter, setStockFilter] = useState("All");
  const [sortOrder, setSortOrder] = useState<"recent" | "oldest" | "id-asc" | "price-asc" | "price-desc">("recent");

  // Dropdown open states
  const [openFilterMenu, setOpenFilterMenu] = useState<"category" | "subCategory" | "collection" | "sort" | null>(null);
  const [isMoreFiltersOpen, setIsMoreFiltersOpen] = useState(false);
  const [isBulkMenuOpen, setIsBulkMenuOpen] = useState(false);

  // Toast / banner notifications
  const [toastMsg, setToastMsg] = useState<{ type: "success" | "warn"; text: string } | null>(null);

  // Active Bulk Action Modals
  const [activeModal, setActiveModal] = useState<
    null | "change_category" | "edit_attributes" | "modify_table" | "delete_products" | "download_label" | "export_import"
  >(null);

  // 1. Change Category Modal State
  const [bulkCategoryMode, setBulkCategoryMode] = useState<"existing" | "new">("existing");
  const [bulkCategoryVal, setBulkCategoryVal] = useState("");
  const [bulkNewCategoryVal, setBulkNewCategoryVal] = useState("");
  const [bulkSubCategoryVal, setBulkSubCategoryVal] = useState("");
  const [bulkCollectionVal, setBulkCollectionVal] = useState("");

  // 2. Edit Attributes 2-Step Modal State (Exact Sourcewiz 26-attribute flow)
  const [editAttrStep, setEditAttrStep] = useState<1 | 2>(1);
  const [selectedEditAttrs, setSelectedEditAttrs] = useState<string[]>([]);
  const [editAttrValues, setEditAttrValues] = useState<Record<string, string>>({});
  const [editAttrChips, setEditAttrChips] = useState<Record<string, string[]>>({});
  const [isEditConfirmedSure, setIsEditConfirmedSure] = useState(false);
  const [isSavingBulkEdit, setIsSavingBulkEdit] = useState(false);

  // 3. Modify on Table State
  const [tableRows, setTableRows] = useState<EditableTableRow[]>([]);
  const [uploadingRowPhotoId, setUploadingRowPhotoId] = useState<string | null>(null);

  // 5. Download Label Drawer State (Sourcewiz 3-format slide-over + success popup)
  const [selectedLabelFormat, setSelectedLabelFormat] = useState<LabelFormatType | null>(null);
  const [detailsQrAttrs, setDetailsQrAttrs] = useState<string[]>(DEFAULT_DETAILS_QR_LABEL_ATTRS);
  const [imageDetailsQrAttrs, setImageDetailsQrAttrs] = useState<string[]>(DEFAULT_IMAGE_DETAILS_ATTRS);
  const [setAsDefaultLabel, setSetAsDefaultLabel] = useState(false);
  const [previewLabelFormat, setPreviewLabelFormat] = useState<LabelFormatType | null>(null);
  const [isDownloadingLabels, setIsDownloadingLabels] = useState(false);
  const [labelDownloadSuccessCount, setLabelDownloadSuccessCount] = useState<number | null>(null);

  // 6. Export/Import Slide-Over Drawer, Excel Templates & Bulk Image Update State
  const [exportDrawerMode, setExportDrawerMode] = useState<
    "main" | "templates_list" | "create_template" | "update_images"
  >("main");
  const [expandedTemplateDetailsId, setExpandedTemplateDetailsId] = useState<string | null>(null);
  const [customTemplates, setCustomTemplates] = useState<ExcelExportTemplate[]>(() => {
    try {
      const raw = localStorage.getItem(EXCEL_TEMPLATES_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch {
      // ignore
    }
    return [];
  });
  const [defaultTemplateId, setDefaultTemplateId] = useState<string>(() => {
    return (
      localStorage.getItem(DEFAULT_EXCEL_TEMPLATE_KEY) || BUILT_IN_SW_ALL_DETAILS_TEMPLATE.id
    );
  });
  const [activeTemplateId, setActiveTemplateId] = useState<string>(() => {
    return (
      localStorage.getItem(ACTIVE_EXCEL_TEMPLATE_KEY) ||
      localStorage.getItem(DEFAULT_EXCEL_TEMPLATE_KEY) ||
      BUILT_IN_SW_ALL_DETAILS_TEMPLATE.id
    );
  });
  const [editingTemplateId, setEditingTemplateId] = useState<string | null>(null);
  const [templateNameInput, setTemplateNameInput] = useState("");
  const [templateSelectedAttrs, setTemplateSelectedAttrs] = useState<string[]>([]);
  const [draggedAttrIdx, setDraggedAttrIdx] = useState<number | null>(null);
  const [isUpdatingBulkImages, setIsUpdatingBulkImages] = useState(false);
  const updateExcelInputRef = useRef<HTMLInputElement | null>(null);
  const bulkImagesUpdateInputRef = useRef<HTMLInputElement | null>(null);

  const showToast = (text: string, type: "success" | "warn" = "success") => {
    setToastMsg({ type, text });
    setTimeout(() => {
      setToastMsg((prev) => (prev?.text === text ? null : prev));
    }, 4000);
  };

  // Only display products that have been Authorized & Approved in List Products
  const [approvedIds, setApprovedIds] = useState<Set<string>>(new Set());

  const loadApprovals = async () => {
    try {
      const res = await axiosInstance.get("/catalogue/product-approvals");
      const map = (res.data?.data || {}) as Record<string, { authorized?: boolean; approved?: boolean }>;
      const next = new Set<string>();
      Object.entries(map).forEach(([id, st]) => {
        if (st?.approved) next.add(String(id));
      });
      setApprovedIds(next);
    } catch {
      // keep existing approvedIds on transient error
    }
  };

  const loadProductsFromStorage = () => {
    const cached = readCachedCatalogueProducts(DEFAULT_SOURCEWIZ_PRODUCTS);
    setProducts(cached);
  };

  const syncFromDatabase = async () => {
    const [fresh] = await Promise.all([
      fetchCatalogueProductsFromDb(DEFAULT_SOURCEWIZ_PRODUCTS),
      loadApprovals(),
    ]);
    setProducts(fresh);
  };

  useEffect(() => {
    loadProductsFromStorage();
    syncFromDatabase();
    // Sync Excel Export Templates history from MySQL database
    axiosInstance
      .get("/catalogue/excel-templates")
      .then((res) => {
        const dbList = Array.isArray(res.data?.data) ? res.data.data : [];
        if (dbList.length > 0) {
          const mapped: ExcelExportTemplate[] = dbList.map((t: any) => ({
            id: String(t.id),
            name: String(t.name),
            attributes: Array.isArray(t.attributes) ? t.attributes : [],
            createdAt: t.createdAt,
          }));
          setCustomTemplates(mapped);
          localStorage.setItem(EXCEL_TEMPLATES_STORAGE_KEY, JSON.stringify(mapped));
          const dbDefault = dbList.find((t: any) => t.isDefault);
          if (dbDefault) {
            setDefaultTemplateId(String(dbDefault.id));
            localStorage.setItem(DEFAULT_EXCEL_TEMPLATE_KEY, String(dbDefault.id));
          }
        } else if (customTemplates.length > 0) {
          // Seed existing local templates into MySQL
          customTemplates.forEach((tpl) => {
            axiosInstance
              .post("/catalogue/excel-templates", {
                id: tpl.id,
                name: tpl.name,
                attributes: tpl.attributes,
                isDefault: defaultTemplateId === tpl.id,
              })
              .catch(() => null);
          });
        }
      })
      .catch(() => null);

    const onRefresh = () => {
      loadProductsFromStorage();
      loadApprovals();
    };
    const onFocus = () => syncFromDatabase();
    window.addEventListener("focus", onFocus);
    window.addEventListener("storage", onRefresh);
    window.addEventListener(CATALOGUE_PRODUCTS_UPDATED_EVENT, onRefresh);
    return () => {
      window.removeEventListener("focus", onFocus);
      window.removeEventListener("storage", onRefresh);
      window.removeEventListener(CATALOGUE_PRODUCTS_UPDATED_EVENT, onRefresh);
    };
  }, []);

  useEffect(() => {
    const closeMenus = () => {
      setIsBulkMenuOpen(false);
      setOpenFilterMenu(null);
    };
    window.addEventListener("click", closeMenus);
    return () => window.removeEventListener("click", closeMenus);
  }, []);

  const persistProducts = async (
    updated: CatalogProductItem[],
    changedSubset?: CatalogProductItem[]
  ) => {
    setProducts(updated);
    await persistCatalogueProductsEverywhere(updated, changedSubset);
  };

  const allCategories = useMemo(() => {
    const set = new Set(["All", "Chairs", "Tables", "Storage", "Sofas", "Outdoor", "Decor"]);
    products.forEach((p) => {
      if (p.category && p.category.trim()) set.add(p.category.trim());
    });
    return Array.from(set);
  }, [products]);

  const allSubCategories = useMemo(() => {
    const set = new Set([
      "All",
      "Lounge Chairs",
      "Dining Chairs",
      "Accent Chairs",
      "Sideboards",
      "Coffee Tables",
      "Dining Tables",
    ]);
    products.forEach((p) => {
      if (p.subCategory && p.subCategory.trim()) set.add(p.subCategory.trim());
    });
    return Array.from(set);
  }, [products]);

  const allCollections = useMemo(() => {
    const set = new Set([
      "All",
      "Nordic Haven",
      "Heritage Oak",
      "Modern Minimal",
      "Artisan Atelier",
      "Coastal Retreat",
    ]);
    products.forEach((p) => {
      if (p.collectionName && p.collectionName.trim()) set.add(p.collectionName.trim());
    });
    return Array.from(set);
  }, [products]);

  const filteredProducts = useMemo(() => {
    return products.filter((p) => {
      if (!approvedIds.has(String(p.id))) {
        return false;
      }
      if (categoryFilter !== "All" && (p.category || "").toLowerCase() !== categoryFilter.toLowerCase()) {
        return false;
      }
      if (subCategoryFilter !== "All" && (p.subCategory || "").toLowerCase() !== subCategoryFilter.toLowerCase()) {
        return false;
      }
      if (collectionFilter !== "All" && (p.collectionName || "").toLowerCase() !== collectionFilter.toLowerCase()) {
        return false;
      }
      if (materialFilter !== "All" && !(p.material || "").toLowerCase().includes(materialFilter.toLowerCase())) {
        return false;
      }
      if (stockFilter !== "All" && (p.stockStatus || "").toLowerCase() !== stockFilter.toLowerCase()) {
        return false;
      }

      const q = searchQuery.toLowerCase().trim();
      if (q) {
        const hay = [
          p.sku,
          p.id,
          p.buyerCode,
          p.name,
          p.description,
          p.category,
          p.subCategory,
          p.collectionName,
          p.material,
          p.woodFinish,
          p.metalFinish,
        ]
          .filter(Boolean)
          .join(" ")
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }

      if (smartKeywords.trim()) {
        const tokens = smartKeywords.toLowerCase().trim().split(/\s+/);
        const hay = [
          p.sku,
          p.id,
          p.buyerCode,
          p.name,
          p.description,
          p.category,
          p.subCategory,
          p.collectionName,
          p.material,
          p.woodFinish,
          p.metalFinish,
          p.sizeCm,
          p.dimensions,
        ]
          .filter(Boolean)
          .join(" ")
          .toLowerCase();
        if (!tokens.every((tk) => hay.includes(tk))) return false;
      }

      if (smartPriceMin.trim() !== "" && !isNaN(Number(smartPriceMin))) {
        if ((Number(p.fobPriceUsd) || 0) < Number(smartPriceMin)) return false;
      }
      if (smartPriceMax.trim() !== "" && !isNaN(Number(smartPriceMax))) {
        if ((Number(p.fobPriceUsd) || 0) > Number(smartPriceMax)) return false;
      }

      return true;
    });
  }, [
    products,
    approvedIds,
    categoryFilter,
    subCategoryFilter,
    collectionFilter,
    materialFilter,
    stockFilter,
    searchQuery,
    smartKeywords,
    smartPriceMin,
    smartPriceMax,
  ]);

  const displayedProducts = useMemo(() => {
    const list = [...filteredProducts];
    if (sortOrder === "recent") {
      return list.sort((a, b) => new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime());
    }
    if (sortOrder === "oldest") {
      return list.sort((a, b) => new Date(a.createdAt || 0).getTime() - new Date(b.createdAt || 0).getTime());
    }
    if (sortOrder === "id-asc") {
      return list.sort((a, b) => String(a.sku || a.id).localeCompare(String(b.sku || b.id)));
    }
    if (sortOrder === "price-asc") {
      return list.sort((a, b) => (Number(a.fobPriceUsd) || 0) - (Number(b.fobPriceUsd) || 0));
    }
    if (sortOrder === "price-desc") {
      return list.sort((a, b) => (Number(b.fobPriceUsd) || 0) - (Number(a.fobPriceUsd) || 0));
    }
    return list;
  }, [filteredProducts, sortOrder]);

  const selectedSet = useMemo(() => new Set(selectedIds.map(String)), [selectedIds]);
  const selectedProducts = useMemo(
    () => products.filter((p) => selectedSet.has(String(p.id))),
    [products, selectedSet]
  );

  const allDisplayedSelected =
    displayedProducts.length > 0 && displayedProducts.every((p) => selectedSet.has(String(p.id)));

  // Active Quick-View Product & Prev/Next indices within displayedProducts
  const quickViewIndex = useMemo(() => {
    if (!quickViewProductId) return -1;
    return displayedProducts.findIndex((p) => String(p.id) === String(quickViewProductId));
  }, [displayedProducts, quickViewProductId]);

  const quickViewProduct: CatalogProductItem | null = useMemo(() => {
    if (!quickViewProductId) return null;
    if (quickViewIndex >= 0) return displayedProducts[quickViewIndex];
    return products.find((p) => String(p.id) === String(quickViewProductId)) || null;
  }, [quickViewProductId, quickViewIndex, displayedProducts, products]);

  const quickViewImages = useMemo(
    () => extractProductGalleryUrls(quickViewProduct),
    [quickViewProduct]
  );

  const openProductQuickView = (productId: string) => {
    setQuickViewProductId(String(productId));
    setQuickViewImgIdx(0);
    setQuickViewDeleteConfirm(false);
    setQuickViewShareCopied(false);
  };

  const handleQuickViewPrevProduct = () => {
    if (quickViewIndex > 0) {
      openProductQuickView(String(displayedProducts[quickViewIndex - 1].id));
    }
  };

  const handleQuickViewNextProduct = () => {
    if (quickViewIndex >= 0 && quickViewIndex < displayedProducts.length - 1) {
      openProductQuickView(String(displayedProducts[quickViewIndex + 1].id));
    }
  };

  const handleQuickViewShare = async () => {
    if (!quickViewProduct) return;
    const shareUrl = `${window.location.origin}/admin/sourcewiz/products/${encodeURIComponent(
      String(quickViewProduct.sku || quickViewProduct.id)
    )}`;
    try {
      await navigator.clipboard.writeText(shareUrl);
      setQuickViewShareCopied(true);
      setTimeout(() => setQuickViewShareCopied(false), 2400);
    } catch {
      showToast(`Share link: ${shareUrl}`);
    }
  };

  const handleQuickViewDownloadCurrentImage = async () => {
    if (!quickViewProduct || isDownloadingProductImg) return;
    const imgUrl = quickViewImages[quickViewImgIdx] || quickViewImages[0];
    if (!imgUrl) return;
    setIsDownloadingProductImg(true);
    try {
      const safeSku = String(quickViewProduct.sku || quickViewProduct.id).replace(/[^a-zA-Z0-9_-]/g, "_");
      await downloadImageAsset(imgUrl, `${safeSku}_image_${quickViewImgIdx + 1}`);
      showToast(`Downloaded image ${quickViewImgIdx + 1} for ID: ${quickViewProduct.sku || quickViewProduct.id}`);
    } finally {
      setIsDownloadingProductImg(false);
    }
  };

  const handleQuickViewDownloadAllImages = async () => {
    if (!quickViewProduct || isDownloadingProductImg) return;
    setIsDownloadingProductImg(true);
    try {
      const safeSku = String(quickViewProduct.sku || quickViewProduct.id).replace(/[^a-zA-Z0-9_-]/g, "_");
      for (let i = 0; i < quickViewImages.length; i++) {
        await downloadImageAsset(quickViewImages[i], `${safeSku}_image_${i + 1}`);
      }
      showToast(
        `Downloaded ${quickViewImages.length} image(s) for ID: ${quickViewProduct.sku || quickViewProduct.id}`
      );
    } finally {
      setIsDownloadingProductImg(false);
    }
  };

  const handleQuickViewConfirmDelete = async () => {
    if (!quickViewProduct) return;
    const deletingId = String(quickViewProduct.id);
    const deletingSku = String(quickViewProduct.sku || quickViewProduct.id);
    const nextCandidate =
      quickViewIndex >= 0 && quickViewIndex < displayedProducts.length - 1
        ? String(displayedProducts[quickViewIndex + 1].id)
        : quickViewIndex > 0
        ? String(displayedProducts[quickViewIndex - 1].id)
        : null;

    const remaining = products.filter((p) => String(p.id) !== deletingId);
    setProducts(remaining);
    setSelectedIds((prev) => prev.filter((id) => String(id) !== deletingId));
    await deleteCatalogueProductsEverywhere([deletingId], remaining);

    if (nextCandidate) {
      openProductQuickView(nextCandidate);
    } else {
      setQuickViewProductId(null);
    }
    showToast(`Deleted product ID: ${deletingSku}`);
  };

  const toggleSelectProduct = (id: string) => {
    const strId = String(id);
    setSelectedIds((prev) =>
      prev.includes(strId) ? prev.filter((item) => item !== strId) : [...prev, strId]
    );
  };

  const handleToggleSelectAll = () => {
    if (allDisplayedSelected) {
      const displayedSet = new Set(displayedProducts.map((p) => String(p.id)));
      setSelectedIds((prev) => prev.filter((id) => !displayedSet.has(String(id))));
    } else {
      const merged = new Set([...selectedIds.map(String), ...displayedProducts.map((p) => String(p.id))]);
      setSelectedIds(Array.from(merged));
    }
  };

  const handleClearSelection = () => {
    setSelectedIds([]);
  };

  // Open specific bulk action
  const triggerBulkAction = (
    action: "change_category" | "edit_attributes" | "modify_table" | "delete_products" | "download_label"
  ) => {
    setIsBulkMenuOpen(false);

    if (selectedProducts.length === 0) {
      showToast("Please select at least one product first to run Bulk actions.", "warn");
      return;
    }

    if (action === "change_category") {
      const firstCat = selectedProducts[0]?.category || allCategories.find((c) => c !== "All") || "Chairs";
      setBulkCategoryMode("existing");
      setBulkCategoryVal(firstCat);
      setBulkNewCategoryVal("");
      setBulkSubCategoryVal("");
      setBulkCollectionVal("");
      setActiveModal("change_category");
    } else if (action === "edit_attributes") {
      setEditAttrStep(1);
      setSelectedEditAttrs([]);
      setEditAttrValues({});
      setEditAttrChips({});
      setIsEditConfirmedSure(false);
      setActiveModal("edit_attributes");
    } else if (action === "modify_table") {
      const rows: EditableTableRow[] = selectedProducts.map((p) => {
        const dims = parseDimensions(p);
        return {
          id: String(p.id),
          sku: String(p.sku || p.id || ""),
          buyerCode: String(p.buyerCode || ""),
          name: String(p.name || ""),
          category: String(p.category || ""),
          subCategory: String(p.subCategory || ""),
          collectionName: String(p.collectionName || ""),
          l: dims.l,
          w: dims.w,
          h: dims.h,
          cbm: p.cbm != null ? String(p.cbm) : "",
          material: String(p.material || ""),
          woodFinish: String(p.woodFinish || ""),
          metalFinish: String(p.metalFinish || ""),
          fobPriceUsd: p.fobPriceUsd != null ? String(p.fobPriceUsd) : "0",
          moq: p.moq != null ? String(p.moq) : "1",
          description: String(p.description || ""),
          image: String(p.images?.[0] || p.image || ""),
          finishImage: String(p.finishImage || ""),
        };
      });
      setTableRows(rows);
      setActiveModal("modify_table");
    } else if (action === "delete_products") {
      setActiveModal("delete_products");
    } else if (action === "download_label") {
      try {
        const savedDefault = localStorage.getItem("lii_sourcewiz_label_default_v1");
        if (savedDefault) {
          const parsed = JSON.parse(savedDefault);
          setSelectedLabelFormat(parsed.format || null);
          if (Array.isArray(parsed.detailsQrAttrs) && parsed.detailsQrAttrs.length > 0) {
            setDetailsQrAttrs(parsed.detailsQrAttrs);
          } else {
            setDetailsQrAttrs(DEFAULT_DETAILS_QR_LABEL_ATTRS);
          }
          if (Array.isArray(parsed.imageDetailsQrAttrs) && parsed.imageDetailsQrAttrs.length > 0) {
            setImageDetailsQrAttrs(parsed.imageDetailsQrAttrs);
          } else {
            setImageDetailsQrAttrs(DEFAULT_IMAGE_DETAILS_ATTRS);
          }
          setSetAsDefaultLabel(true);
        } else {
          setSelectedLabelFormat(null);
          setDetailsQrAttrs(DEFAULT_DETAILS_QR_LABEL_ATTRS);
          setImageDetailsQrAttrs(DEFAULT_IMAGE_DETAILS_ATTRS);
          setSetAsDefaultLabel(false);
        }
      } catch {
        setSelectedLabelFormat(null);
        setDetailsQrAttrs(DEFAULT_DETAILS_QR_LABEL_ATTRS);
        setImageDetailsQrAttrs(DEFAULT_IMAGE_DETAILS_ATTRS);
        setSetAsDefaultLabel(false);
      }
      setPreviewLabelFormat(null);
      setActiveModal("download_label");
    }
  };

  /* ── Bulk Action Handlers ── */
  const handleApplyChangeCategory = async () => {
    const targetCat =
      bulkCategoryMode === "new" ? bulkNewCategoryVal.trim() : bulkCategoryVal.trim();
    if (!targetCat) {
      showToast("Please choose or enter a category name.", "warn");
      return;
    }

    const changedList: CatalogProductItem[] = [];
    const updated = products.map((p) => {
      if (!selectedSet.has(String(p.id))) return p;
      const nextItem: CatalogProductItem = {
        ...p,
        category: targetCat,
        ...(bulkSubCategoryVal.trim() ? { subCategory: bulkSubCategoryVal.trim() } : {}),
        ...(bulkCollectionVal.trim() ? { collectionName: bulkCollectionVal.trim() } : {}),
        fullDetails: {
          ...(p.fullDetails || {}),
          category: targetCat,
          ...(bulkSubCategoryVal.trim() ? { subCategory: bulkSubCategoryVal.trim() } : {}),
          ...(bulkCollectionVal.trim() ? { collectionName: bulkCollectionVal.trim() } : {}),
        },
      };
      changedList.push(nextItem);
      return nextItem;
    });

    await persistProducts(updated, changedList);
    setActiveModal(null);
    showToast(`Updated category to "${targetCat}" for ${changedList.length} product(s).`);
  };

  const handleToggleEditAttrSelection = (attr: string) => {
    setSelectedEditAttrs((prev) =>
      prev.includes(attr) ? prev.filter((a) => a !== attr) : [...prev, attr]
    );
  };

  const handleToggleSelectAll26Attrs = () => {
    if (selectedEditAttrs.length === EDITABLE_26_ATTRIBUTES.length) {
      setSelectedEditAttrs([]);
    } else {
      setSelectedEditAttrs([...EDITABLE_26_ATTRIBUTES]);
    }
  };

  const handleRemoveSelectedEditAttrRow = (attr: string) => {
    setSelectedEditAttrs((prev) => {
      const next = prev.filter((a) => a !== attr);
      if (next.length === 0) {
        setEditAttrStep(1);
        setIsEditConfirmedSure(false);
      }
      return next;
    });
  };

  const handleAddChipForAttr = (attr: string, rawToken: string) => {
    const token = rawToken.trim();
    if (!token) return;
    setEditAttrChips((prev) => {
      const existing = prev[attr] || [];
      if (existing.includes(token)) return prev;
      return { ...prev, [attr]: [...existing, token] };
    });
    setEditAttrValues((prev) => ({ ...prev, [attr]: "" }));
  };

  const handleRemoveChipForAttr = (attr: string, chipToRemove: string) => {
    setEditAttrChips((prev) => ({
      ...prev,
      [attr]: (prev[attr] || []).filter((c) => c !== chipToRemove),
    }));
  };

  const handleApplyEditAttributes = async () => {
    // Strictly block until "Yes, I am sure" checkbox is checked
    if (!isEditConfirmedSure || selectedEditAttrs.length === 0 || isSavingBulkEdit) {
      return;
    }

    setIsSavingBulkEdit(true);
    try {
      const explicitCbmEdited = selectedEditAttrs.includes("CBM");
      const changedList: CatalogProductItem[] = [];

      const getResolvedValue = (attr: string): string => {
        if (CHIP_TAG_EDIT_ATTRS.has(attr)) {
          const chips = editAttrChips[attr] || [];
          const pending = (editAttrValues[attr] || "").trim();
          const allTokens = pending && !chips.includes(pending) ? [...chips, pending] : chips;
          return allTokens.join(", ").trim();
        }
        return (editAttrValues[attr] || "").trim();
      };

      const updated = products.map((p) => {
        if (!selectedSet.has(String(p.id))) return p;
        const fd: Record<string, any> = { ...(p.fullDetails || {}) };
        const next: CatalogProductItem = { ...p, fullDetails: fd };

        for (const attr of selectedEditAttrs) {
          const val = getResolvedValue(attr);
          switch (attr) {
            case "Collection Name":
              next.collectionName = val;
              fd.collectionName = val;
              break;
            case "Color":
              next.color = val;
              fd.color = val;
              break;
            case "Production Technique":
              next.productionTechnique = val;
              fd.productionTechnique = val;
              break;
            case "Material":
              next.material = val;
              fd.material = val;
              break;
            case "Size (CM)": {
              next.sizeCm = val;
              next.dimensions = val;
              fd.sizeCm = val;
              const nums = val.match(/\d+(?:\.\d+)?/g);
              if (nums && nums.length >= 3) {
                const l = parseFloat(nums[0]);
                const w = parseFloat(nums[1]);
                const h = parseFloat(nums[2]);
                if (!isNaN(l) && !isNaN(w) && !isNaN(h)) {
                  next.lengthCm = l;
                  next.widthCm = w;
                  next.heightCm = h;
                  fd.lengthCm = String(l);
                  fd.widthCm = String(w);
                  fd.heightCm = String(h);
                  if (!explicitCbmEdited && l > 0 && w > 0 && h > 0) {
                    const computedCbm = Number(((l * w * h) / 1000000).toFixed(3));
                    next.cbm = computedCbm;
                    fd.cbm = String(computedCbm);
                  }
                }
              }
              break;
            }
            case "Product Name":
              next.name = val || next.sku || next.name;
              fd.productName = val;
              break;
            case "Assembled/KD":
              next.assembledKd = val;
              fd.assembledKd = val;
              break;
            case "Selling Price": {
              const cleanedNum = parseFloat(val.replace(/[^0-9.-]/g, ""));
              const price = !isNaN(cleanedNum) ? Number(Math.max(0, cleanedNum).toFixed(2)) : 0;
              next.fobPriceUsd = price;
              fd.sellingPriceVal = String(price);
              break;
            }
            case "20'ft":
              next.container20ft = val;
              fd.ft20 = val;
              fd.container20ft = val;
              break;
            case "Metal Finish":
              next.metalFinish = val;
              fd.metalFinish = val;
              break;
            case "Wood Finish":
              next.woodFinish = val;
              fd.woodFinish = val;
              break;
            case "CBM": {
              const cbmNum = parseFloat(val.replace(/[^0-9.-]/g, ""));
              const finalCbm = !isNaN(cbmNum) ? Number(Math.max(0, cbmNum).toFixed(3)) : 0;
              next.cbm = finalCbm;
              fd.cbm = String(finalCbm);
              break;
            }
            case "Loadability (40'ft HC)":
              next.loadability40hc = val;
              fd.loadability40ftHc = val;
              fd.loadability40hc = val;
              break;
            case "40'ft GP": {
              const gpNum = parseInt(val.replace(/[^0-9]/g, ""), 10);
              next.gp40ft = !isNaN(gpNum) ? gpNum : 0;
              fd.gp40ft = val;
              break;
            }
            case "Theme":
              next.theme = val;
              fd.theme = val;
              break;
            case "Season":
              next.season = val;
              fd.season = val;
              break;
            case "Product Cost":
              next.productCost = val;
              fd.internalCostPriceVal = val;
              fd.costPriceVal = val;
              break;
            case "Search keywords":
              next.searchKeywords = val;
              fd.searchKeywords = val;
              break;
            case "Vendor Name":
              next.vendorName = val;
              fd.vendorName = val;
              break;
            case "Price from Vendor":
              next.priceFromVendor = val;
              fd.priceFromVendorVal = val;
              break;
            case "Exclusive For":
              next.exclusiveFor = val;
              fd.exclusiveFor = val;
              break;
            case "Sampling Time":
              next.samplingTime = val;
              fd.samplingTime = val;
              break;
            case "Production Time":
              next.productionTime = val;
              fd.productionTime = val;
              fd.leadTimeDays = val;
              break;
            case "MOQ": {
              const moqNum = parseInt(val.replace(/[^0-9]/g, ""), 10);
              next.moq = !isNaN(moqNum) ? Math.max(1, moqNum) : 1;
              fd.moq = String(next.moq);
              break;
            }
            case "Remarks":
              next.remarks = val;
              fd.remarks = val;
              if (!next.description) {
                next.description = val;
                fd.description = val;
              }
              break;
            case "Buyer session notes":
              next.buyerSessionNotes = val;
              fd.buyerSessionNotes = val;
              break;
            default:
              break;
          }
        }

        changedList.push(next);
        return next;
      });

      await persistProducts(updated, changedList);
      setActiveModal(null);
      setIsEditConfirmedSure(false);
      showToast(
        `Updated ${selectedEditAttrs.length} attribute(s) across ${changedList.length} product(s) in database.`
      );
    } finally {
      setIsSavingBulkEdit(false);
    }
  };

  const handleUpdateTableRow = (rowId: string, field: keyof EditableTableRow, value: string) => {
    setTableRows((prev) =>
      prev.map((row) => {
        if (row.id !== rowId) return row;
        const next = { ...row, [field]: value };
        if (field === "l" || field === "w" || field === "h") {
          const lNum = parseFloat(next.l);
          const wNum = parseFloat(next.w);
          const hNum = parseFloat(next.h);
          if (!isNaN(lNum) && !isNaN(wNum) && !isNaN(hNum) && lNum > 0 && wNum > 0 && hNum > 0) {
            next.cbm = ((lNum * wNum * hNum) / 1000000).toFixed(3);
          }
        }
        return next;
      })
    );
  };

  const handleSaveModifyOnTable = async () => {
    const rowMap = new Map(tableRows.map((r) => [String(r.id), r]));
    const changedList: CatalogProductItem[] = [];
    const updated = products.map((p) => {
      const edited = rowMap.get(String(p.id));
      if (!edited) return p;

      const lNum = edited.l.trim() !== "" && !isNaN(Number(edited.l)) ? Number(edited.l) : null;
      const wNum = edited.w.trim() !== "" && !isNaN(Number(edited.w)) ? Number(edited.w) : null;
      const hNum = edited.h.trim() !== "" && !isNaN(Number(edited.h)) ? Number(edited.h) : null;
      const hasFullDims = lNum != null && wNum != null && hNum != null && lNum > 0 && wNum > 0 && hNum > 0;
      const sizeText = hasFullDims ? `${lNum} x ${wNum} x ${hNum} cm` : p.sizeCm || p.dimensions || "";
      const cbmNum =
        edited.cbm.trim() !== "" && !isNaN(Number(edited.cbm))
          ? Number(Number(edited.cbm).toFixed(3))
          : hasFullDims
          ? Number(((lNum! * wNum! * hNum!) / 1000000).toFixed(3))
          : Number(p.cbm) || 0;

      const primaryImg = edited.image || p.images?.[0] || p.image || "";
      const restImages = Array.isArray(p.images) ? p.images.slice(1) : [];

      const nextItem: CatalogProductItem = {
        ...p,
        sku: edited.sku.trim() || p.sku,
        buyerCode: edited.buyerCode.trim(),
        name: edited.name.trim() || edited.sku.trim() || p.name,
        category: edited.category.trim(),
        subCategory: edited.subCategory.trim(),
        collectionName: edited.collectionName.trim(),
        lengthCm: lNum,
        widthCm: wNum,
        heightCm: hNum,
        sizeCm: sizeText,
        dimensions: sizeText,
        cbm: cbmNum,
        material: edited.material.trim(),
        woodFinish: edited.woodFinish.trim(),
        metalFinish: edited.metalFinish.trim(),
        fobPriceUsd:
          edited.fobPriceUsd.trim() !== "" && !isNaN(Number(edited.fobPriceUsd))
            ? Number(edited.fobPriceUsd)
            : 0,
        moq:
          edited.moq.trim() !== "" && !isNaN(Number(edited.moq))
            ? Math.max(1, Math.round(Number(edited.moq)))
            : 1,
        description: edited.description,
        image: primaryImg,
        images: primaryImg ? [primaryImg, ...restImages] : p.images,
        finishImage: edited.finishImage,
        fullDetails: {
          ...(p.fullDetails || {}),
          productId: edited.sku.trim() || p.sku,
          buyerCode: edited.buyerCode.trim(),
          productName: edited.name.trim() || edited.sku.trim() || p.name,
          category: edited.category.trim(),
          subCategory: edited.subCategory.trim(),
          collectionName: edited.collectionName.trim(),
          lengthCm: lNum != null ? String(lNum) : "",
          widthCm: wNum != null ? String(wNum) : "",
          heightCm: hNum != null ? String(hNum) : "",
          sizeCm: sizeText,
          cbm: String(cbmNum),
          material: edited.material.trim(),
          woodFinish: edited.woodFinish.trim(),
          metalFinish: edited.metalFinish.trim(),
          sellingPriceVal:
            edited.fobPriceUsd.trim() !== "" && !isNaN(Number(edited.fobPriceUsd))
              ? String(Number(edited.fobPriceUsd))
              : "0",
          moq:
            edited.moq.trim() !== "" && !isNaN(Number(edited.moq))
              ? String(Math.max(1, Math.round(Number(edited.moq))))
              : "1",
          description: edited.description,
          finishImage: edited.finishImage,
        },
      };
      changedList.push(nextItem);
      return nextItem;
    });

    await persistProducts(updated, changedList);
    setActiveModal(null);
    showToast(`Saved table modifications for ${changedList.length} product(s) in database.`);
  };

  const handleConfirmBulkDelete = async () => {
    const idsToDelete = selectedProducts.map((p) => String(p.id));
    const count = idsToDelete.length;
    const updated = products.filter((p) => !selectedSet.has(String(p.id)));
    setProducts(updated);
    await deleteCatalogueProductsEverywhere(idsToDelete, updated);
    setSelectedIds([]);
    setActiveModal(null);
    showToast(`Deleted ${count} product(s) from Laxmi Gallery.`);
  };

  const activeLabelAttrs =
    selectedLabelFormat === "details_qr"
      ? detailsQrAttrs
      : selectedLabelFormat === "image_details_qr"
      ? imageDetailsQrAttrs
      : [];

  const handleToggleLabelAttr = (attr: string) => {
    if (selectedLabelFormat !== "details_qr" && selectedLabelFormat !== "image_details_qr") return;
    const current = selectedLabelFormat === "details_qr" ? detailsQrAttrs : imageDetailsQrAttrs;
    const exists = current.includes(attr);
    if (!exists && current.length >= 9) {
      showToast("You can select upto 9 attributes only.", "warn");
      return;
    }
    const next = exists ? current.filter((a) => a !== attr) : [...current, attr];
    if (selectedLabelFormat === "details_qr") {
      setDetailsQrAttrs(next);
    } else {
      setImageDetailsQrAttrs(next);
    }
  };

  const handlePrintLabels = async () => {
    if (!selectedLabelFormat || isDownloadingLabels) return;
    const targetList = selectedProducts;
    if (targetList.length === 0) return;

    setIsDownloadingLabels(true);
    try {
      if (setAsDefaultLabel) {
        localStorage.setItem(
          "lii_sourcewiz_label_default_v1",
          JSON.stringify({
            format: selectedLabelFormat,
            detailsQrAttrs,
            imageDetailsQrAttrs,
          })
        );
      } else {
        localStorage.removeItem("lii_sourcewiz_label_default_v1");
      }

      const chosenAttrs =
        selectedLabelFormat === "details_qr"
          ? detailsQrAttrs
          : selectedLabelFormat === "image_details_qr"
          ? imageDetailsQrAttrs
          : [];

      await generateAndDownloadSourcewizLabelsPdf(targetList, {
        format: selectedLabelFormat,
        attributes: chosenAttrs,
        companyName: "Laxmi Ideal Interiors",
      });

      const downloadedCount = targetList.length;
      setActiveModal(null);
      setLabelDownloadSuccessCount(downloadedCount);
    } finally {
      setIsDownloadingLabels(false);
    }
  };

  /* ── Export / Import Data, Custom Templates & Bulk Image Update Handlers ── */
  const allExportTemplates: ExcelExportTemplate[] = useMemo(
    () => [BUILT_IN_SW_ALL_DETAILS_TEMPLATE, ...customTemplates],
    [customTemplates]
  );

  const activeExportTemplate: ExcelExportTemplate = useMemo(
    () =>
      allExportTemplates.find((t) => t.id === activeTemplateId) ||
      BUILT_IN_SW_ALL_DETAILS_TEMPLATE,
    [allExportTemplates, activeTemplateId]
  );

  const exportTargetProducts: CatalogProductItem[] = useMemo(
    () => (selectedProducts.length > 0 ? selectedProducts : displayedProducts),
    [selectedProducts, displayedProducts]
  );

  const persistCustomTemplates = (nextList: ExcelExportTemplate[], nextActiveId?: string) => {
    setCustomTemplates(nextList);
    localStorage.setItem(EXCEL_TEMPLATES_STORAGE_KEY, JSON.stringify(nextList));
    if (nextActiveId) {
      setActiveTemplateId(nextActiveId);
      localStorage.setItem(ACTIVE_EXCEL_TEMPLATE_KEY, nextActiveId);
    }
  };

  const handleSelectExportTemplate = (tplId: string) => {
    setActiveTemplateId(tplId);
    localStorage.setItem(ACTIVE_EXCEL_TEMPLATE_KEY, tplId);
  };

  const handleSetDefaultExportTemplate = (tplId: string) => {
    setDefaultTemplateId(tplId);
    setActiveTemplateId(tplId);
    localStorage.setItem(DEFAULT_EXCEL_TEMPLATE_KEY, tplId);
    localStorage.setItem(ACTIVE_EXCEL_TEMPLATE_KEY, tplId);
    const customMatch = customTemplates.find((t) => t.id === tplId);
    if (customMatch) {
      axiosInstance
        .post("/catalogue/excel-templates", {
          id: customMatch.id,
          name: customMatch.name,
          attributes: customMatch.attributes,
          isDefault: true,
        })
        .catch(() => null);
    } else {
      // Built-in SW - All Details made default: clear is_default on custom templates
      customTemplates.forEach((ct) => {
        axiosInstance
          .post("/catalogue/excel-templates", {
            id: ct.id,
            name: ct.name,
            attributes: ct.attributes,
            isDefault: false,
          })
          .catch(() => null);
      });
    }
    showToast("Set as default export template.");
  };

  const handleDeleteCustomTemplate = (tplId: string) => {
    const nextList = customTemplates.filter((t) => t.id !== tplId);
    const nextDefault =
      defaultTemplateId === tplId ? BUILT_IN_SW_ALL_DETAILS_TEMPLATE.id : defaultTemplateId;
    if (defaultTemplateId === tplId) {
      setDefaultTemplateId(nextDefault);
      localStorage.setItem(DEFAULT_EXCEL_TEMPLATE_KEY, nextDefault);
    }
    const nextActive = activeTemplateId === tplId ? nextDefault : activeTemplateId;
    persistCustomTemplates(nextList, nextActive);
    axiosInstance.delete(`/catalogue/excel-templates/${encodeURIComponent(tplId)}`).catch(() => null);
    showToast("Template deleted.");
  };

  const handleOpenTemplatesHistory = () => {
    setExpandedTemplateDetailsId(null);
    setExportDrawerMode("templates_list");
  };

  const handleOpenCreateTemplate = (existingTpl?: ExcelExportTemplate) => {
    if (existingTpl && !existingTpl.isBuiltIn) {
      setEditingTemplateId(existingTpl.id);
      setTemplateNameInput(existingTpl.name);
      setTemplateSelectedAttrs([...existingTpl.attributes]);
    } else {
      setEditingTemplateId(null);
      setTemplateNameInput("");
      setTemplateSelectedAttrs([]);
    }
    setExportDrawerMode("create_template");
  };

  const handleToggleTemplateAttr = (attr: string) => {
    setTemplateSelectedAttrs((prev) =>
      prev.includes(attr) ? prev.filter((a) => a !== attr) : [...prev, attr]
    );
  };

  const handleToggleAllTemplateAttrs = () => {
    if (templateSelectedAttrs.length === ALL_EXPORT_TEMPLATE_ATTRIBUTES.length) {
      setTemplateSelectedAttrs([]);
    } else {
      setTemplateSelectedAttrs([...ALL_EXPORT_TEMPLATE_ATTRIBUTES]);
    }
  };

  const handleSaveCustomTemplate = () => {
    const trimmedName = templateNameInput.trim();
    if (!trimmedName) {
      showToast("Please enter a template name.", "warn");
      return;
    }
    if (templateSelectedAttrs.length === 0) {
      showToast("Please select at least one detail on the left.", "warn");
      return;
    }

    if (editingTemplateId) {
      const nextList = customTemplates.map((t) =>
        t.id === editingTemplateId
          ? { ...t, name: trimmedName, attributes: [...templateSelectedAttrs] }
          : t
      );
      persistCustomTemplates(nextList, editingTemplateId);
      axiosInstance
        .post("/catalogue/excel-templates", {
          id: editingTemplateId,
          name: trimmedName,
          attributes: [...templateSelectedAttrs],
          isDefault: defaultTemplateId === editingTemplateId,
        })
        .catch(() => null);
      setExportDrawerMode("templates_list");
      showToast(`Template "${trimmedName}" updated!`);
      return;
    }

    const newTpl: ExcelExportTemplate = {
      id: `tpl_${Date.now()}`,
      name: trimmedName,
      attributes: [...templateSelectedAttrs],
      createdAt: new Date().toISOString(),
    };
    const nextList = [newTpl, ...customTemplates];
    persistCustomTemplates(nextList, newTpl.id);
    axiosInstance
      .post("/catalogue/excel-templates", {
        id: newTpl.id,
        name: newTpl.name,
        attributes: newTpl.attributes,
        isDefault: false,
      })
      .catch(() => null);
    setExportDrawerMode("templates_list");
    showToast(`Template "${trimmedName}" saved to template history!`);
  };

  const handleDownloadTemplateExcel = () => {
    const source = exportTargetProducts;
    if (source.length === 0) {
      showToast("No products available to export.", "warn");
      return;
    }

    const orderedCols =
      activeExportTemplate.attributes.length > 0
        ? activeExportTemplate.attributes
        : ALL_EXPORT_TEMPLATE_ATTRIBUTES;

    // Build rows strictly with ONLY the attributes selected in the active template, in exact order
    const rows = source.map((p) => {
      const rowObj: Record<string, string | number> = {};
      orderedCols.forEach((colName) => {
        rowObj[colName] = getExportCellValueForAttribute(p, colName);
      });
      return rowObj;
    });

    const ws = XLSX.utils.json_to_sheet(rows, { header: orderedCols });
    ws["!cols"] = orderedCols.map((col) => ({
      wch:
        col === "Image" || col === "Remarks" || col === "Buyer session notes"
          ? 34
          : col === "Product Name" || col === "Collection Name" || col === "Material"
          ? 24
          : 18,
    }));

    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Products");
    const safeTplName = activeExportTemplate.name.replace(/[^a-zA-Z0-9_-]/g, "_");
    const stamp = new Date().toISOString().split("T")[0];
    XLSX.writeFile(wb, `${safeTplName}_${stamp}.xlsx`);
    showToast(
      `Exported ${source.length} product(s) using template "${activeExportTemplate.name}".`
    );
  };

  const handleBulkUpsertExcel = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const buf = await file.arrayBuffer();
      const wb = XLSX.read(buf, { type: "array" });
      const sheet = wb.Sheets[wb.SheetNames[0]];
      const rawRows = XLSX.utils.sheet_to_json<Record<string, any>>(sheet, { defval: "" });

      if (rawRows.length === 0) {
        showToast("The uploaded spreadsheet has no data rows.", "warn");
        return;
      }

      const norm = (k: string) => String(k || "").toLowerCase().replace(/[^a-z0-9]/g, "");
      const presentCols = new Set<string>(Object.keys(rawRows[0] || {}).map(norm));
      const hasAnyCol = (aliases: string[]) => aliases.some((a) => presentCols.has(a));
      const pickVal = (nr: Record<string, string>, aliases: string[]): string => {
        for (const a of aliases) {
          if (nr[a] !== undefined) return nr[a];
        }
        return "";
      };

      const bySku = new Map<string, CatalogProductItem>();
      products.forEach((p) => bySku.set(String(p.sku || p.id).trim().toLowerCase(), p));

      let updatedCount = 0;
      let addedCount = 0;
      const addedList: CatalogProductItem[] = [];
      const updatedMap = new Map<string, CatalogProductItem>();

      rawRows.forEach((raw, idx) => {
        const nr: Record<string, string> = {};
        Object.keys(raw).forEach((k) => {
          nr[norm(k)] = String(raw[k] ?? "").trim();
        });

        const sku = pickVal(nr, [
          "productid",
          "itemcodesku",
          "sku",
          "itemcode",
          "id",
          "code",
        ]);
        const nameCol = pickVal(nr, ["productname", "name"]);
        if (!sku && !nameCol) return;

        const key = sku.toLowerCase();
        const existing = key ? bySku.get(key) : undefined;

        const hasLwhCols = hasAnyCol(["lcm", "lengthcm", "wcm", "widthcm", "hcm", "heightcm"]);
        const hasSizeCol = hasAnyCol(["sizecm", "dimensions", "size"]);
        const rawSizeStr = pickVal(nr, ["sizecm", "dimensions", "size"]);

        let lNum: number | null = existing?.lengthCm ?? null;
        let wNum: number | null = existing?.widthCm ?? null;
        let hNum: number | null = existing?.heightCm ?? null;

        if (hasLwhCols) {
          const lv = pickVal(nr, ["lcm", "lengthcm", "l"]);
          const wv = pickVal(nr, ["wcm", "widthcm", "w"]);
          const hv = pickVal(nr, ["hcm", "heightcm", "h"]);
          if (lv !== "" && !isNaN(Number(lv))) lNum = Number(lv);
          if (wv !== "" && !isNaN(Number(wv))) wNum = Number(wv);
          if (hv !== "" && !isNaN(Number(hv))) hNum = Number(hv);
        } else if (hasSizeCol && rawSizeStr) {
          const nums = rawSizeStr.match(/\d+(?:\.\d+)?/g);
          if (nums && nums.length >= 3) {
            lNum = parseFloat(nums[0]);
            wNum = parseFloat(nums[1]);
            hNum = parseFloat(nums[2]);
          }
        }

        const hasDims = lNum != null && wNum != null && hNum != null && lNum > 0 && wNum > 0 && hNum > 0;
        const sizeLabel = hasSizeCol
          ? rawSizeStr
          : hasDims
          ? `${lNum}X${wNum}X${hNum}`
          : existing?.sizeCm || existing?.dimensions || "";

        const hasCbmCol = hasAnyCol(["cbm", "unitcbm"]);
        const cbmStr = pickVal(nr, ["cbm", "unitcbm"]);
        const cbmNum =
          hasCbmCol && cbmStr !== "" && !isNaN(Number(cbmStr))
            ? Number(cbmStr)
            : (hasLwhCols || hasSizeCol) && hasDims
            ? Number(((lNum! * wNum! * hNum!) / 1000000).toFixed(3))
            : existing?.cbm ?? 0;

        const hasImgCol = hasAnyCol(["image", "imageurl", "photo", "thumbnail"]);
        const imgVal = pickVal(nr, ["image", "imageurl", "photo", "thumbnail"]);

        if (existing) {
          updatedCount++;
          const fd = { ...(existing.fullDetails || {}) };
          const nextItem: CatalogProductItem = {
            ...existing,
            sku: sku || existing.sku,
            lengthCm: lNum,
            widthCm: wNum,
            heightCm: hNum,
            sizeCm: sizeLabel,
            dimensions: sizeLabel,
            cbm: cbmNum,
          };

          if (hasAnyCol(["buyercode"])) {
            nextItem.buyerCode = pickVal(nr, ["buyercode"]);
            fd.buyerCode = nextItem.buyerCode;
          }
          if (hasAnyCol(["productname", "name"]) && nameCol) {
            nextItem.name = nameCol;
            fd.productName = nameCol;
          }
          if (hasAnyCol(["category"])) {
            nextItem.category = pickVal(nr, ["category"]) || existing.category;
            fd.category = nextItem.category;
          }
          if (hasAnyCol(["subcategory"])) {
            nextItem.subCategory = pickVal(nr, ["subcategory"]);
            fd.subCategory = nextItem.subCategory;
          }
          if (hasAnyCol(["collectionname", "collection"])) {
            nextItem.collectionName = pickVal(nr, ["collectionname", "collection"]);
            fd.collectionName = nextItem.collectionName;
          }
          if (hasAnyCol(["color"])) {
            nextItem.color = pickVal(nr, ["color"]);
            fd.color = nextItem.color;
          }
          if (hasAnyCol(["productiontechnique"])) {
            nextItem.productionTechnique = pickVal(nr, ["productiontechnique"]);
            fd.productionTechnique = nextItem.productionTechnique;
          }
          if (hasAnyCol(["material"])) {
            nextItem.material = pickVal(nr, ["material"]);
            fd.material = nextItem.material;
          }
          if (hasAnyCol(["woodfinish", "woodprimaryfinish", "finish"])) {
            nextItem.woodFinish = pickVal(nr, ["woodfinish", "woodprimaryfinish", "finish"]);
            fd.woodFinish = nextItem.woodFinish;
          }
          if (hasAnyCol(["metalfinish"])) {
            nextItem.metalFinish = pickVal(nr, ["metalfinish"]);
            fd.metalFinish = nextItem.metalFinish;
          }
          if (hasAnyCol(["sellingprice", "fobpriceusd", "price"])) {
            const pv = pickVal(nr, ["sellingprice", "fobpriceusd", "price"]).replace(/[^0-9.-]/g, "");
            if (pv !== "" && !isNaN(Number(pv))) {
              nextItem.fobPriceUsd = Number(pv);
              fd.sellingPriceVal = String(nextItem.fobPriceUsd);
            }
          }
          if (hasAnyCol(["moq"])) {
            const mv = pickVal(nr, ["moq"]).replace(/[^0-9]/g, "");
            if (mv !== "" && !isNaN(Number(mv))) {
              nextItem.moq = Math.max(1, Number(mv));
              fd.moq = String(nextItem.moq);
            }
          }
          if (hasAnyCol(["assembledkd", "assemblykdassembled"])) {
            nextItem.assembledKd = pickVal(nr, ["assembledkd", "assemblykdassembled"]);
            fd.assembledKd = nextItem.assembledKd;
          }
          if (hasAnyCol(["theme"])) {
            nextItem.theme = pickVal(nr, ["theme"]);
            fd.theme = nextItem.theme;
          }
          if (hasAnyCol(["season"])) {
            nextItem.season = pickVal(nr, ["season"]);
            fd.season = nextItem.season;
          }
          if (hasAnyCol(["productcost", "costprice"])) {
            nextItem.productCost = pickVal(nr, ["productcost", "costprice"]);
            fd.internalCostPriceVal = nextItem.productCost;
          }
          if (hasAnyCol(["searchkeywords", "keywords"])) {
            nextItem.searchKeywords = pickVal(nr, ["searchkeywords", "keywords"]);
            fd.searchKeywords = nextItem.searchKeywords;
          }
          if (hasAnyCol(["vendorname", "vendor"])) {
            nextItem.vendorName = pickVal(nr, ["vendorname", "vendor"]);
            fd.vendorName = nextItem.vendorName;
          }
          if (hasAnyCol(["pricefromvendor", "vendorprice"])) {
            nextItem.priceFromVendor = pickVal(nr, ["pricefromvendor", "vendorprice"]);
            fd.priceFromVendorVal = nextItem.priceFromVendor;
          }
          if (hasAnyCol(["samplingtime"])) {
            nextItem.samplingTime = pickVal(nr, ["samplingtime"]);
            fd.samplingTime = nextItem.samplingTime;
          }
          if (hasAnyCol(["productiontime"])) {
            nextItem.productionTime = pickVal(nr, ["productiontime"]);
            fd.productionTime = nextItem.productionTime;
          }
          if (hasAnyCol(["remarks", "description"])) {
            const rv = pickVal(nr, ["remarks", "description"]);
            nextItem.remarks = rv;
            fd.remarks = rv;
            if (hasAnyCol(["description"])) {
              nextItem.description = pickVal(nr, ["description"]);
              fd.description = nextItem.description;
            }
          }
          if (hasAnyCol(["exclusivefor"])) {
            nextItem.exclusiveFor = pickVal(nr, ["exclusivefor"]);
            fd.exclusiveFor = nextItem.exclusiveFor;
          }
          if (hasAnyCol(["20ft", "ft20"])) {
            nextItem.container20ft = pickVal(nr, ["20ft", "ft20"]);
            fd.ft20 = nextItem.container20ft;
          }
          if (hasAnyCol(["loadability40fthc", "40fthc"])) {
            nextItem.loadability40hc = pickVal(nr, ["loadability40fthc", "40fthc"]);
            fd.loadability40ftHc = nextItem.loadability40hc;
          }
          if (hasAnyCol(["40ftgp", "gp40ft"])) {
            const gv = pickVal(nr, ["40ftgp", "gp40ft"]).replace(/[^0-9]/g, "");
            if (gv !== "" && !isNaN(Number(gv))) {
              nextItem.gp40ft = Number(gv);
            }
            fd.gp40ft = pickVal(nr, ["40ftgp", "gp40ft"]);
          }
          if (hasAnyCol(["buyersessionnotes"])) {
            nextItem.buyerSessionNotes = pickVal(nr, ["buyersessionnotes"]);
            fd.buyerSessionNotes = nextItem.buyerSessionNotes;
          }
          if (hasImgCol && imgVal) {
            nextItem.image = imgVal;
            nextItem.images = [imgVal, ...(Array.isArray(existing.images) ? existing.images.slice(1) : [])];
          }

          fd.sizeCm = sizeLabel;
          fd.cbm = String(cbmNum);
          nextItem.fullDetails = fd;
          updatedMap.set(String(existing.id), nextItem);
        } else {
          addedCount++;
          const finalSku = sku || `SKU-${Date.now()}-${idx + 1}`;
          const pv = pickVal(nr, ["sellingprice", "fobpriceusd", "price"]).replace(/[^0-9.-]/g, "");
          const mv = pickVal(nr, ["moq"]).replace(/[^0-9]/g, "");
          const gv = pickVal(nr, ["40ftgp", "gp40ft"]).replace(/[^0-9]/g, "");

          addedList.push({
            id: `${Date.now()}_${idx}`,
            sku: finalSku,
            buyerCode: pickVal(nr, ["buyercode"]),
            name: nameCol || finalSku,
            category: pickVal(nr, ["category"]) || "Furniture",
            subCategory: pickVal(nr, ["subcategory"]),
            collectionName: pickVal(nr, ["collectionname", "collection"]),
            color: pickVal(nr, ["color"]),
            productionTechnique: pickVal(nr, ["productiontechnique"]),
            lengthCm: lNum,
            widthCm: wNum,
            heightCm: hNum,
            sizeCm: sizeLabel,
            dimensions: sizeLabel,
            cbm: cbmNum,
            material: pickVal(nr, ["material"]),
            woodFinish: pickVal(nr, ["woodfinish", "woodprimaryfinish", "finish"]),
            metalFinish: pickVal(nr, ["metalfinish"]),
            fobPriceUsd: pv !== "" && !isNaN(Number(pv)) ? Number(pv) : 0,
            moq: mv !== "" && !isNaN(Number(mv)) ? Math.max(1, Number(mv)) : 1,
            gp40ft: gv !== "" && !isNaN(Number(gv)) ? Number(gv) : 0,
            loadability40hc: pickVal(nr, ["loadability40fthc", "40fthc"]),
            container20ft: pickVal(nr, ["20ft", "ft20"]),
            assembledKd: pickVal(nr, ["assembledkd", "assemblykdassembled"]),
            theme: pickVal(nr, ["theme"]),
            season: pickVal(nr, ["season"]),
            productCost: pickVal(nr, ["productcost", "costprice"]),
            searchKeywords: pickVal(nr, ["searchkeywords", "keywords"]),
            vendorName: pickVal(nr, ["vendorname", "vendor"]),
            priceFromVendor: pickVal(nr, ["pricefromvendor", "vendorprice"]),
            samplingTime: pickVal(nr, ["samplingtime"]),
            productionTime: pickVal(nr, ["productiontime"]),
            remarks: pickVal(nr, ["remarks", "description"]),
            exclusiveFor: pickVal(nr, ["exclusivefor"]),
            buyerSessionNotes: pickVal(nr, ["buyersessionnotes"]),
            stockStatus: nr.stockstatus || "In Stock",
            description: pickVal(nr, ["description", "remarks"]),
            image: imgVal,
            images: imgVal ? [imgVal] : [],
            createdAt: new Date().toISOString(),
          });
        }
      });

      const merged = [
        ...addedList,
        ...products.map((p) => updatedMap.get(String(p.id)) || p),
      ];
      await persistProducts(merged, [...addedList, ...Array.from(updatedMap.values())]);
      setActiveModal(null);
      showToast(`Excel import complete: ${addedCount} added, ${updatedCount} updated.`);
    } catch (err: any) {
      showToast(`Failed to parse spreadsheet: ${err?.message || "Invalid file"}`, "warn");
    } finally {
      e.target.value = "";
    }
  };

  const handleBulkImagesFilesMatched = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    if (files.length === 0) return;
    setIsUpdatingBulkImages(true);
    try {
      const candidatePool = selectedProducts.length > 0 ? selectedProducts : products;
      const byNormSku = new Map<string, CatalogProductItem>();
      candidatePool.forEach((p) => {
        const k = String(p.sku || p.id).trim().toLowerCase();
        if (k) byNormSku.set(k, p);
      });

      const uploadedForProduct = new Map<string, string[]>();
      let unmatchedFiles: string[] = [];

      for (const file of files) {
        const baseName = file.name.replace(/\.[^/.]+$/, "").trim();
        const lowerBase = baseName.toLowerCase();
        // Match exact SKU or SKU prefix before _, -, or space (e.g. "12694.jpg", "12694_2.png", "12694-side.jpg")
        let matchedProd = byNormSku.get(lowerBase);
        if (!matchedProd) {
          const prefixToken = lowerBase.split(/[_\-\s]+/)[0];
          matchedProd = byNormSku.get(prefixToken);
        }
        // If single product is selected and user picked photo(s), assign directly to that selected product
        if (!matchedProd && selectedProducts.length === 1) {
          matchedProd = selectedProducts[0];
        }

        const url = await uploadSinglePhoto(file);
        if (!url) continue;

        if (matchedProd) {
          const pid = String(matchedProd.id);
          const list = uploadedForProduct.get(pid) || [];
          list.push(url);
          uploadedForProduct.set(pid, list);
        } else {
          unmatchedFiles.push(file.name);
        }
      }

      if (uploadedForProduct.size === 0) {
        showToast(
          `No filenames matched Product IDs (${unmatchedFiles.slice(0, 3).join(", ")}). Name files by Product ID (e.g. 12694.jpg) or upload per product below.`,
          "warn"
        );
        return;
      }

      const changedList: CatalogProductItem[] = [];
      const updated = products.map((p) => {
        const newUrls = uploadedForProduct.get(String(p.id));
        if (!newUrls || newUrls.length === 0) return p;
        const existingUrls = extractProductGalleryUrls(p).filter((u) => u !== FALLBACK_IMG);
        const mergedUrls = [...newUrls, ...existingUrls.filter((u) => !newUrls.includes(u))];
        const nextItem: CatalogProductItem = {
          ...p,
          image: mergedUrls[0],
          images: mergedUrls,
        };
        changedList.push(nextItem);
        return nextItem;
      });

      await persistProducts(updated, changedList);
      showToast(
        `Updated images for ${changedList.length} product(s)${
          unmatchedFiles.length > 0 ? ` (${unmatchedFiles.length} unmatched skipped)` : ""
        }.`
      );
    } finally {
      setIsUpdatingBulkImages(false);
      e.target.value = "";
    }
  };

  const handleSingleTargetProductImageReplace = async (
    productId: string,
    file: File | undefined
  ) => {
    if (!file) return;
    setIsUpdatingBulkImages(true);
    try {
      const url = await uploadSinglePhoto(file);
      if (!url) return;
      let changedItem: CatalogProductItem | null = null;
      const updated = products.map((p) => {
        if (String(p.id) !== String(productId)) return p;
        const existingUrls = extractProductGalleryUrls(p).filter((u) => u !== FALLBACK_IMG);
        const mergedUrls = [url, ...existingUrls.filter((u) => u !== url)];
        changedItem = {
          ...p,
          image: mergedUrls[0],
          images: mergedUrls,
        };
        return changedItem;
      });
      await persistProducts(updated, changedItem ? [changedItem] : undefined);
      showToast("Product image updated!");
    } finally {
      setIsUpdatingBulkImages(false);
    }
  };

  return (
    <div
      data-no-enhance="true"
      style={{
        padding: "22px 34px 64px",
        maxWidth: 1440,
        margin: "0 auto",
        fontFamily: "'Inter', system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif",
        color: "#111827",
      }}
    >
      {/* Toast Notification */}
      {toastMsg && (
        <div
          style={{
            marginBottom: 16,
            padding: "11px 16px",
            borderRadius: 8,
            background: toastMsg.type === "warn" ? "#FFFBEB" : "#EAF4F1",
            border: toastMsg.type === "warn" ? "1px solid #F59E0B" : "1px solid #237868",
            color: toastMsg.type === "warn" ? "#92400E" : "#1B5E50",
            fontSize: 13.5,
            fontWeight: 600,
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
          }}
        >
          <span>{toastMsg.text}</span>
          <button
            type="button"
            onClick={() => setToastMsg(null)}
            style={{ background: "none", border: "none", fontSize: 16, cursor: "pointer", color: "inherit" }}
          >
            ×
          </button>
        </div>
      )}

      {/* Breadcrumb: Dashboard / All Products / Manage Products */}
      <div
        style={{
          display: "flex",
          alignItems: "center",
          gap: 8,
          fontSize: 13,
          color: "#6B7280",
          marginBottom: 10,
        }}
      >
        <Link to="/admin/sourcewiz" style={{ color: "#6B7280", textDecoration: "none" }}>
          Dashboard
        </Link>
        <span style={{ color: "#9CA3AF" }}>/</span>
        <Link to="/admin/sourcewiz/products" style={{ color: "#6B7280", textDecoration: "none" }}>
          All Products
        </Link>
        <span style={{ color: "#9CA3AF" }}>/</span>
        <span style={{ color: "#111827", fontWeight: 500 }}>Manage Products</span>
      </div>

      {/* Page Title */}
      <h1
        style={{
          fontSize: 20,
          fontWeight: 600,
          color: "#374151",
          margin: "0 0 18px 0",
          letterSpacing: "-0.01em",
        }}
      >
        Manage Products
      </h1>

      {/* Control Row 1: Search here | Smart Search  <--->  Select all | Export/Import data | Bulk actions */}
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          flexWrap: "wrap",
          gap: 14,
          marginBottom: 14,
        }}
      >
        {/* Left: Pill Search + Smart Search */}
        <div style={{ display: "flex", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
          <div
            style={{
              display: "flex",
              alignItems: "center",
              width: 265,
              height: 38,
              borderRadius: 9999,
              border: "1px solid #D1D5DB",
              background: "#FFFFFF",
              overflow: "hidden",
              paddingLeft: 16,
            }}
          >
            <input
              type="text"
              placeholder="Search here"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              style={{
                flex: 1,
                border: "none",
                outline: "none",
                fontSize: 13.5,
                color: "#111827",
                background: "transparent",
                minWidth: 0,
              }}
            />
            <div
              style={{
                width: 40,
                height: "100%",
                borderLeft: "1px solid #E5E7EB",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                color: "#6B7280",
              }}
            >
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <circle cx="11" cy="11" r="7.5" />
                <path d="m20 20-3.8-3.8" strokeLinecap="round" />
              </svg>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setIsSmartSearchOpen((v) => !v)}
            style={{
              height: 36,
              padding: "0 18px",
              borderRadius: 9999,
              border: isSmartSearchOpen ? "1.5px solid #6366F1" : "1px solid #C7D2FE",
              background: "#D5DCFA",
              color: "#3730A3",
              fontSize: 13,
              fontWeight: 600,
              cursor: "pointer",
            }}
          >
            Smart Search
          </button>
        </div>

        {/* Right: Select all + Export/Import data + Bulk actions */}
        <div style={{ display: "flex", alignItems: "center", gap: 14, flexWrap: "wrap" }}>
          {/* Select all */}
          <label
            onClick={handleToggleSelectAll}
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: 9,
              cursor: "pointer",
              userSelect: "none",
              fontSize: 14,
              fontWeight: 600,
              color: "#111827",
              marginRight: 4,
            }}
          >
            <span
              style={{
                width: 20,
                height: 20,
                borderRadius: 4,
                border: allDisplayedSelected ? "1.5px solid #237868" : "1.5px solid #D1D5DB",
                background: allDisplayedSelected ? "#237868" : "#FFFFFF",
                display: "inline-flex",
                alignItems: "center",
                justifyContent: "center",
                transition: "all 0.15s ease",
              }}
            >
              {allDisplayedSelected && (
                <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="#FFFFFF" strokeWidth="3">
                  <polyline points="20 6 9 17 4 12" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              )}
            </span>
            <span>Select all</span>
          </label>

          {/* Export/Import data */}
          <button
            type="button"
            onClick={() => {
              setExportDrawerMode("main");
              setExpandedTemplateDetailsId(null);
              setActiveModal("export_import");
            }}
            style={{
              height: 38,
              padding: "0 16px",
              borderRadius: 6,
              border: "1px solid #237868",
              background: "#EDF6F4",
              color: "#1E5B4F",
              fontSize: 13.5,
              fontWeight: 600,
              cursor: "pointer",
            }}
          >
            Export/Import data
          </button>

          {/* Bulk actions dropdown */}
          <div style={{ position: "relative" }} onClick={(e) => e.stopPropagation()}>
            <button
              type="button"
              onClick={() => setIsBulkMenuOpen((v) => !v)}
              style={{
                height: 38,
                padding: "0 16px",
                borderRadius: 6,
                border: "none",
                background: "#237868",
                color: "#FFFFFF",
                fontSize: 13.5,
                fontWeight: 600,
                display: "inline-flex",
                alignItems: "center",
                gap: 10,
                cursor: "pointer",
              }}
            >
              <span>Bulk actions</span>
              <span
                style={{
                  width: 16,
                  height: 16,
                  borderRadius: "50%",
                  background: "#FFFFFF",
                  display: "inline-flex",
                  alignItems: "center",
                  justifyContent: "center",
                }}
              >
                <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="#237868" strokeWidth="3">
                  <polyline points="6 9 12 15 18 9" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              </span>
            </button>

            {isBulkMenuOpen && (
              <div
                style={{
                  position: "absolute",
                  top: "calc(100% + 6px)",
                  right: 0,
                  width: 210,
                  background: "#FFFFFF",
                  border: "1px solid #E5E7EB",
                  borderRadius: 8,
                  boxShadow: "0 12px 28px rgba(15, 23, 42, 0.14)",
                  zIndex: 80,
                  padding: "6px 0",
                  overflow: "hidden",
                }}
              >
                {[
                  {
                    key: "change_category" as const,
                    label: "Change Category",
                    icon: (
                      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#6B7280" strokeWidth="2">
                        <path d="M17.5 19H9a7 7 0 1 1 6.71-9h1.79a4.5 4.5 0 1 1 0 9Z" strokeLinejoin="round" />
                        <path d="M12 13v5m0-5-2 2m2-2 2 2" strokeLinecap="round" strokeLinejoin="round" />
                      </svg>
                    ),
                  },
                  {
                    key: "edit_attributes" as const,
                    label: "Edit Attributes",
                    icon: (
                      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#6B7280" strokeWidth="2">
                        <path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4Z" strokeLinejoin="round" />
                        <path d="M12 20h9" strokeLinecap="round" />
                      </svg>
                    ),
                  },
                  {
                    key: "modify_table" as const,
                    label: "Modify on Table",
                    icon: (
                      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#374151" strokeWidth="2">
                        <rect x="3" y="4" width="18" height="16" rx="2" />
                        <path d="M3 9h18M9 9v11M15 9v11" />
                      </svg>
                    ),
                  },
                  {
                    key: "delete_products" as const,
                    label: "Delete Products",
                    icon: (
                      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#6B7280" strokeWidth="2">
                        <path d="M3 6h18M8 6V4h8v2m-9 0 1 14h8l1-14" strokeLinecap="round" strokeLinejoin="round" />
                      </svg>
                    ),
                  },
                  {
                    key: "download_label" as const,
                    label: "Download Label",
                    icon: (
                      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#111827" strokeWidth="2">
                        <rect x="3" y="3" width="7" height="7" rx="1" />
                        <rect x="14" y="3" width="7" height="7" rx="1" />
                        <rect x="3" y="14" width="7" height="7" rx="1" />
                        <path d="M14 14h3v3h-3zM18 18h3v3h-3zM18 14h3M14 18v3" />
                      </svg>
                    ),
                  },
                ].filter((item) => {
                  if (item.key === "delete_products") return canDeleteGallery;
                  if (item.key === "change_category" || item.key === "edit_attributes" || item.key === "modify_table") {
                    return canEditGallery;
                  }
                  return true;
                }).map((item) => (
                  <button
                    key={item.key}
                    type="button"
                    onClick={() => triggerBulkAction(item.key)}
                    style={{
                      width: "100%",
                      padding: "10px 16px",
                      border: "none",
                      background: "transparent",
                      display: "flex",
                      alignItems: "center",
                      gap: 12,
                      fontSize: 13.5,
                      fontWeight: 500,
                      color: "#374151",
                      cursor: "pointer",
                      textAlign: "left",
                    }}
                    onMouseEnter={(e) => (e.currentTarget.style.background = "#E2F4F0")}
                    onMouseLeave={(e) => (e.currentTarget.style.background = "transparent")}
                  >
                    <span style={{ display: "inline-flex", flexShrink: 0 }}>{item.icon}</span>
                    <span>{item.label}</span>
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Smart Search Bar (collapsible) */}
      {isSmartSearchOpen && (
        <div
          style={{
            background: "#EEF2FF",
            border: "1px solid #C7D2FE",
            borderRadius: 10,
            padding: "12px 16px",
            marginBottom: 14,
            display: "flex",
            alignItems: "center",
            flexWrap: "wrap",
            gap: 12,
          }}
        >
          <input
            type="text"
            placeholder="Smart multi-keyword filter (e.g. mango natural dining)..."
            value={smartKeywords}
            onChange={(e) => setSmartKeywords(e.target.value)}
            style={{
              flex: "1 1 260px",
              height: 34,
              padding: "0 12px",
              borderRadius: 6,
              border: "1px solid #A5B4FC",
              fontSize: 13,
              background: "#FFFFFF",
            }}
          />
          <input
            type="number"
            placeholder="Min FOB ($)"
            value={smartPriceMin}
            onChange={(e) => setSmartPriceMin(e.target.value)}
            style={{
              width: 120,
              height: 34,
              padding: "0 10px",
              borderRadius: 6,
              border: "1px solid #A5B4FC",
              fontSize: 13,
              background: "#FFFFFF",
            }}
          />
          <input
            type="number"
            placeholder="Max FOB ($)"
            value={smartPriceMax}
            onChange={(e) => setSmartPriceMax(e.target.value)}
            style={{
              width: 120,
              height: 34,
              padding: "0 10px",
              borderRadius: 6,
              border: "1px solid #A5B4FC",
              fontSize: 13,
              background: "#FFFFFF",
            }}
          />
          {(smartKeywords || smartPriceMin || smartPriceMax) && (
            <button
              type="button"
              onClick={() => {
                setSmartKeywords("");
                setSmartPriceMin("");
                setSmartPriceMax("");
              }}
              style={{
                border: "none",
                background: "transparent",
                color: "#4338CA",
                fontWeight: 600,
                fontSize: 12.5,
                cursor: "pointer",
              }}
            >
              Clear Smart Search
            </button>
          )}
        </div>
      )}

      {/* Control Row 2: Category | Sub Category | Collection N...  <--->  More Filters | Recent first */}
      <div
        onClick={(e) => e.stopPropagation()}
        style={{
          background: "#F9FAFB",
          borderRadius: 9999,
          padding: "7px 10px",
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          flexWrap: "wrap",
          gap: 10,
          marginBottom: 16,
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
          {/* Category */}
          <div style={{ position: "relative" }}>
            <button
              type="button"
              onClick={() => setOpenFilterMenu((m) => (m === "category" ? null : "category"))}
              style={{
                height: 34,
                padding: "0 15px",
                borderRadius: 9999,
                border: categoryFilter !== "All" ? "1.5px solid #237868" : "1px solid #EAECEF",
                background: "#FFFFFF",
                color: categoryFilter !== "All" ? "#237868" : "#1F2937",
                fontSize: 13,
                fontWeight: 500,
                display: "inline-flex",
                alignItems: "center",
                gap: 8,
                cursor: "pointer",
              }}
            >
              <span>{categoryFilter === "All" ? "Category" : categoryFilter}</span>
              <span style={{ fontSize: 11, color: "#6B7280" }}>⌄</span>
            </button>
            {openFilterMenu === "category" && (
              <div style={filterPopoverStyle}>
                {allCategories.map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => {
                      setCategoryFilter(cat);
                      setOpenFilterMenu(null);
                    }}
                    style={filterOptionStyle(categoryFilter === cat)}
                  >
                    {cat}
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Sub Category */}
          <div style={{ position: "relative" }}>
            <button
              type="button"
              onClick={() => setOpenFilterMenu((m) => (m === "subCategory" ? null : "subCategory"))}
              style={{
                height: 34,
                padding: "0 15px",
                borderRadius: 9999,
                border: subCategoryFilter !== "All" ? "1.5px solid #237868" : "1px solid #EAECEF",
                background: "#FFFFFF",
                color: subCategoryFilter !== "All" ? "#237868" : "#1F2937",
                fontSize: 13,
                fontWeight: 500,
                display: "inline-flex",
                alignItems: "center",
                gap: 8,
                cursor: "pointer",
              }}
            >
              <span>{subCategoryFilter === "All" ? "Sub Category" : subCategoryFilter}</span>
              <span style={{ fontSize: 11, color: "#6B7280" }}>⌄</span>
            </button>
            {openFilterMenu === "subCategory" && (
              <div style={filterPopoverStyle}>
                {allSubCategories.map((sub) => (
                  <button
                    key={sub}
                    type="button"
                    onClick={() => {
                      setSubCategoryFilter(sub);
                      setOpenFilterMenu(null);
                    }}
                    style={filterOptionStyle(subCategoryFilter === sub)}
                  >
                    {sub}
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Collection Name */}
          <div style={{ position: "relative" }}>
            <button
              type="button"
              onClick={() => setOpenFilterMenu((m) => (m === "collection" ? null : "collection"))}
              style={{
                height: 34,
                padding: "0 15px",
                borderRadius: 9999,
                border: collectionFilter !== "All" ? "1.5px solid #237868" : "1px solid #EAECEF",
                background: "#FFFFFF",
                color: collectionFilter !== "All" ? "#237868" : "#1F2937",
                fontSize: 13,
                fontWeight: 500,
                display: "inline-flex",
                alignItems: "center",
                gap: 8,
                cursor: "pointer",
              }}
            >
              <span>{collectionFilter === "All" ? "Collection N..." : collectionFilter}</span>
              <span style={{ fontSize: 11, color: "#6B7280" }}>⌄</span>
            </button>
            {openFilterMenu === "collection" && (
              <div style={filterPopoverStyle}>
                {allCollections.map((col) => (
                  <button
                    key={col}
                    type="button"
                    onClick={() => {
                      setCollectionFilter(col);
                      setOpenFilterMenu(null);
                    }}
                    style={filterOptionStyle(collectionFilter === col)}
                  >
                    {col}
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Right: More Filters + Recent first */}
        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          <button
            type="button"
            onClick={() => setIsMoreFiltersOpen((v) => !v)}
            style={{
              height: 34,
              padding: "0 15px",
              borderRadius: 9999,
              border:
                isMoreFiltersOpen || materialFilter !== "All" || stockFilter !== "All"
                  ? "1.5px solid #237868"
                  : "1px solid #E5E7EB",
              background: "#FFFFFF",
              color: "#374151",
              fontSize: 13,
              fontWeight: 500,
              display: "inline-flex",
              alignItems: "center",
              gap: 7,
              cursor: "pointer",
            }}
          >
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4">
              <line x1="4" y1="6" x2="20" y2="6" />
              <line x1="6" y1="12" x2="18" y2="12" />
              <line x1="9" y1="18" x2="15" y2="18" />
            </svg>
            <span>More Filters</span>
          </button>

          <div style={{ position: "relative" }}>
            <button
              type="button"
              onClick={() => setOpenFilterMenu((m) => (m === "sort" ? null : "sort"))}
              style={{
                height: 34,
                padding: "0 15px",
                borderRadius: 9999,
                border: "1px solid #E5E7EB",
                background: "#FFFFFF",
                color: "#111827",
                fontSize: 13,
                fontWeight: 600,
                display: "inline-flex",
                alignItems: "center",
                gap: 7,
                cursor: "pointer",
              }}
            >
              <span style={{ fontSize: 12 }}>⇅</span>
              <span>
                {sortOrder === "recent"
                  ? "Recent first"
                  : sortOrder === "oldest"
                  ? "Oldest first"
                  : sortOrder === "id-asc"
                  ? "ID / SKU (A-Z)"
                  : sortOrder === "price-asc"
                  ? "Price: Low to High"
                  : "Price: High to Low"}
              </span>
            </button>
            {openFilterMenu === "sort" && (
              <div style={{ ...filterPopoverStyle, left: "auto", right: 0 }}>
                {[
                  { id: "recent", label: "Recent first" },
                  { id: "oldest", label: "Oldest first" },
                  { id: "id-asc", label: "ID / SKU (A-Z)" },
                  { id: "price-asc", label: "Price: Low to High" },
                  { id: "price-desc", label: "Price: High to Low" },
                ].map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => {
                      setSortOrder(opt.id as any);
                      setOpenFilterMenu(null);
                    }}
                    style={filterOptionStyle(sortOrder === opt.id)}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* More Filters Expanded Bar */}
      {isMoreFiltersOpen && (
        <div
          style={{
            background: "#F9FAFB",
            border: "1px solid #E5E7EB",
            borderRadius: 10,
            padding: "14px 18px",
            marginBottom: 16,
            display: "flex",
            alignItems: "center",
            flexWrap: "wrap",
            gap: 20,
          }}
        >
          <div>
            <label style={{ display: "block", fontSize: 11.5, fontWeight: 600, color: "#6B7280", marginBottom: 4 }}>
              Material
            </label>
            <select
              value={materialFilter}
              onChange={(e) => setMaterialFilter(e.target.value)}
              style={{
                height: 34,
                padding: "0 10px",
                borderRadius: 6,
                border: "1px solid #D1D5DB",
                background: "#FFFFFF",
                fontSize: 13,
              }}
            >
              <option value="All">All Materials</option>
              <option value="Wood">Wood / Mango / Acacia / Oak</option>
              <option value="Metal">Metal / Iron / Steel</option>
              <option value="Leather">Leather</option>
              <option value="Fabric">Fabric / Boucle</option>
            </select>
          </div>

          <div>
            <label style={{ display: "block", fontSize: 11.5, fontWeight: 600, color: "#6B7280", marginBottom: 4 }}>
              Stock Status
            </label>
            <select
              value={stockFilter}
              onChange={(e) => setStockFilter(e.target.value)}
              style={{
                height: 34,
                padding: "0 10px",
                borderRadius: 6,
                border: "1px solid #D1D5DB",
                background: "#FFFFFF",
                fontSize: 13,
              }}
            >
              <option value="All">All Statuses</option>
              <option value="In Stock">In Stock</option>
              <option value="Made to Order">Made to Order</option>
              <option value="Low Stock">Low Stock</option>
            </select>
          </div>

          {(categoryFilter !== "All" ||
            subCategoryFilter !== "All" ||
            collectionFilter !== "All" ||
            materialFilter !== "All" ||
            stockFilter !== "All") && (
            <button
              type="button"
              onClick={() => {
                setCategoryFilter("All");
                setSubCategoryFilter("All");
                setCollectionFilter("All");
                setMaterialFilter("All");
                setStockFilter("All");
              }}
              style={{
                marginTop: 16,
                background: "none",
                border: "none",
                color: "#E11D48",
                fontWeight: 600,
                fontSize: 12.5,
                cursor: "pointer",
                textDecoration: "underline",
              }}
            >
              Reset All Filters
            </button>
          )}
        </div>
      )}

      {/* Selected Banner (Exact match to Screenshot 3: periwinkle blue bar) */}
      {selectedIds.length > 0 && (
        <div
          style={{
            background: "#C6D7FA",
            borderRadius: 6,
            padding: "11px 18px",
            marginBottom: 16,
            display: "flex",
            alignItems: "center",
            gap: 24,
          }}
        >
          <span style={{ fontSize: 13.5, color: "#374151", fontWeight: 500 }}>
            {selectedIds.length} {selectedIds.length === 1 ? "product" : "products"} selected
          </span>

          <button
            type="button"
            onClick={handleClearSelection}
            style={{
              background: "none",
              border: "none",
              padding: 0,
              display: "inline-flex",
              alignItems: "center",
              gap: 7,
              cursor: "pointer",
              color: "#1F2937",
              fontSize: 13.5,
              fontWeight: 600,
            }}
          >
            <span
              style={{
                width: 16,
                height: 16,
                borderRadius: "50%",
                background: "#1F2937",
                color: "#FFFFFF",
                display: "inline-flex",
                alignItems: "center",
                justifyContent: "center",
                fontSize: 11,
                lineHeight: 1,
              }}
            >
              ×
            </span>
            <span>Clear selection</span>
          </button>
        </div>
      )}

      {/* Showing Counter */}
      <div style={{ fontSize: 13, color: "#6B7280", marginBottom: 14 }}>
        Showing {displayedProducts.length === 0 ? 0 : 1}-{displayedProducts.length} of {filteredProducts.length} Products
      </div>

      {/* 4-Column Product Selection Grid */}
      {displayedProducts.length === 0 ? (
        <div
          style={{
            background: "#FFFFFF",
            border: "1px dashed #D1D5DB",
            borderRadius: 12,
            padding: "64px 20px",
            textAlign: "center",
          }}
        >
          <div style={{ fontSize: 16, fontWeight: 600, color: "#1F2937", marginBottom: 6 }}>
            No products found
          </div>
          <div style={{ fontSize: 13, color: "#6B7280" }}>
            Try clearing your search or filters, or import products via Export/Import data.
          </div>
        </div>
      ) : (
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fill, minmax(245px, 1fr))",
            gap: 18,
          }}
        >
          {displayedProducts.map((product) => {
            const isSelected = selectedSet.has(String(product.id));
            const primaryCardImg = extractProductGalleryUrls(product)[0] || FALLBACK_IMG;
            return (
              <div
                key={product.id}
                onClick={() => openProductQuickView(String(product.id))}
                style={{
                  background: "#FFFFFF",
                  border: isSelected ? "1.5px solid #237868" : "1px solid #EAECEF",
                  borderRadius: 10,
                  padding: "14px 16px 16px",
                  position: "relative",
                  cursor: "pointer",
                  display: "flex",
                  flexDirection: "column",
                  boxShadow: isSelected
                    ? "0 6px 18px rgba(35, 120, 104, 0.12)"
                    : "0 1px 3px rgba(15, 23, 42, 0.03)",
                  transition: "box-shadow 0.15s ease, border-color 0.15s ease",
                }}
              >
                {/* Top-Left Always-Visible Selection Checkbox */}
                <div
                  onClick={(e) => {
                    e.stopPropagation();
                    toggleSelectProduct(String(product.id));
                  }}
                  title={isSelected ? "Deselect product" : "Select product"}
                  style={{
                    width: 20,
                    height: 20,
                    borderRadius: 3,
                    border: isSelected ? "1.5px solid #237868" : "1.5px solid #9CA3AF",
                    background: isSelected ? "#237868" : "#FFFFFF",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    marginBottom: 4,
                  }}
                >
                  {isSelected && (
                    <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="#FFFFFF" strokeWidth="3">
                      <polyline points="20 6 9 17 4 12" strokeLinecap="round" strokeLinejoin="round" />
                    </svg>
                  )}
                </div>

                {/* Product Image */}
                <div
                  style={{
                    height: 195,
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    padding: "4px 8px",
                    overflow: "hidden",
                  }}
                >
                  <img
                    src={primaryCardImg}
                    alt={product.name || String(product.sku || product.id)}
                    style={{
                      maxWidth: "100%",
                      maxHeight: "100%",
                      objectFit: "contain",
                    }}
                    onError={(e) => {
                      (e.target as HTMLImageElement).src = FALLBACK_IMG;
                    }}
                  />
                </div>

                {/* Bottom ID & Added Date */}
                <div style={{ marginTop: 12 }}>
                  <div style={{ fontSize: 14.5, fontWeight: 600, color: "#374151" }}>
                    ID : {product.sku || product.id}
                  </div>
                  <div style={{ fontSize: 12.5, color: "#9CA3AF", marginTop: 3 }}>
                    Added on {formatProductDate(product.createdAt)}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* ========================================================================
          MODAL 1: CHANGE CATEGORY
          ======================================================================== */}
      {activeModal === "change_category" && (
        <div style={modalBackdropStyle} onClick={() => setActiveModal(null)}>
          <div style={{ ...modalBoxStyle, maxWidth: 480 }} onClick={(e) => e.stopPropagation()}>
            <div style={modalHeaderStyle}>
              <h3 style={{ margin: 0, fontSize: 17, fontWeight: 700 }}>
                Change Category ({selectedProducts.length} selected)
              </h3>
              <button type="button" onClick={() => setActiveModal(null)} style={closeBtnStyle}>
                ×
              </button>
            </div>

            <div style={{ padding: "20px 22px", display: "flex", flexDirection: "column", gap: 16 }}>
              <div style={{ display: "flex", gap: 10 }}>
                <button
                  type="button"
                  onClick={() => setBulkCategoryMode("existing")}
                  style={segBtnStyle(bulkCategoryMode === "existing")}
                >
                  Select Existing Category
                </button>
                <button
                  type="button"
                  onClick={() => setBulkCategoryMode("new")}
                  style={segBtnStyle(bulkCategoryMode === "new")}
                >
                  + New Category
                </button>
              </div>

              {bulkCategoryMode === "existing" ? (
                <div>
                  <label style={fieldLabelStyle}>Category *</label>
                  <select
                    value={bulkCategoryVal}
                    onChange={(e) => setBulkCategoryVal(e.target.value)}
                    style={inputStyle}
                  >
                    {allCategories
                      .filter((c) => c !== "All")
                      .map((cat) => (
                        <option key={cat} value={cat}>
                          {cat}
                        </option>
                      ))}
                  </select>
                </div>
              ) : (
                <div>
                  <label style={fieldLabelStyle}>New Category Name *</label>
                  <input
                    type="text"
                    placeholder="Enter new category..."
                    value={bulkNewCategoryVal}
                    onChange={(e) => setBulkNewCategoryVal(e.target.value)}
                    style={inputStyle}
                  />
                </div>
              )}

              <div>
                <label style={fieldLabelStyle}>Sub Category (Optional — leave blank to keep existing)</label>
                <input
                  type="text"
                  list="sw-subcategories-list"
                  placeholder="Select or type sub category..."
                  value={bulkSubCategoryVal}
                  onChange={(e) => setBulkSubCategoryVal(e.target.value)}
                  style={inputStyle}
                />
                <datalist id="sw-subcategories-list">
                  {allSubCategories
                    .filter((s) => s !== "All")
                    .map((sub) => (
                      <option key={sub} value={sub} />
                    ))}
                </datalist>
              </div>

              <div>
                <label style={fieldLabelStyle}>Collection Name (Optional — leave blank to keep existing)</label>
                <input
                  type="text"
                  list="sw-collections-list"
                  placeholder="Select or type collection..."
                  value={bulkCollectionVal}
                  onChange={(e) => setBulkCollectionVal(e.target.value)}
                  style={inputStyle}
                />
                <datalist id="sw-collections-list">
                  {allCollections
                    .filter((c) => c !== "All")
                    .map((col) => (
                      <option key={col} value={col} />
                    ))}
                </datalist>
              </div>
            </div>

            <div style={modalFooterStyle}>
              <button type="button" onClick={() => setActiveModal(null)} style={secondaryBtnStyle}>
                Cancel
              </button>
              <button type="button" onClick={handleApplyChangeCategory} style={primaryBtnStyle}>
                Update Category
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================
          MODAL 2: EDIT ATTRIBUTES (EXACT 2-STEP SOURCEWIZ 26-ATTRIBUTE MODAL)
          ======================================================================== */}
      {activeModal === "edit_attributes" && (
        <div style={modalBackdropStyle} onClick={() => setActiveModal(null)}>
          <div
            style={{
              width: "100%",
              maxWidth: 660,
              background: "#FFFFFF",
              borderRadius: 6,
              boxShadow: "0 20px 50px rgba(15, 23, 42, 0.22)",
              overflow: "hidden",
            }}
            onClick={(e) => e.stopPropagation()}
          >
            {editAttrStep === 1 ? (
              /* ── STEP 1: Select attributes you wish to edit ── */
              <>
                <div style={{ padding: "28px 32px 18px" }}>
                  <h2
                    style={{
                      margin: 0,
                      fontSize: 20,
                      fontWeight: 700,
                      color: "#0F172A",
                      letterSpacing: "-0.01em",
                    }}
                  >
                    Select attributes you wish to edit
                  </h2>
                  <div style={{ fontSize: 13.5, color: "#4B5563", marginTop: 10 }}>
                    These values will be updated on all selected products
                  </div>

                  {/* Select all 26 attributes */}
                  <div
                    style={{
                      marginTop: 22,
                      paddingBottom: 14,
                      borderBottom: "1px solid #F3F4F6",
                    }}
                  >
                    <label
                      onClick={(e) => {
                        e.preventDefault();
                        handleToggleSelectAll26Attrs();
                      }}
                      style={{
                        display: "inline-flex",
                        alignItems: "center",
                        gap: 10,
                        cursor: "pointer",
                        userSelect: "none",
                      }}
                    >
                      <span
                        style={{
                          width: 20,
                          height: 20,
                          borderRadius: 3,
                          border:
                            selectedEditAttrs.length === EDITABLE_26_ATTRIBUTES.length
                              ? "1.5px solid #237868"
                              : "1px solid #E5E7EB",
                          background:
                            selectedEditAttrs.length === EDITABLE_26_ATTRIBUTES.length
                              ? "#237868"
                              : "#FFFFFF",
                          display: "inline-flex",
                          alignItems: "center",
                          justifyContent: "center",
                        }}
                      >
                        {selectedEditAttrs.length === EDITABLE_26_ATTRIBUTES.length && (
                          <svg
                            width="12"
                            height="12"
                            viewBox="0 0 24 24"
                            fill="none"
                            stroke="#FFFFFF"
                            strokeWidth="3"
                          >
                            <polyline
                              points="20 6 9 17 4 12"
                              strokeLinecap="round"
                              strokeLinejoin="round"
                            />
                          </svg>
                        )}
                      </span>
                      <span style={{ fontSize: 13.5, fontWeight: 500, color: "#1F2937" }}>
                        Select all {EDITABLE_26_ATTRIBUTES.length} attributes
                      </span>
                    </label>
                  </div>

                  {/* 2-Column 26 Attributes Scrollable Grid */}
                  <div
                    style={{
                      marginTop: 16,
                      maxHeight: 380,
                      overflowY: "auto",
                      paddingRight: 6,
                      display: "grid",
                      gridTemplateColumns: "1fr 1fr",
                      rowGap: 16,
                      columnGap: 28,
                    }}
                  >
                    {EDITABLE_26_ATTRIBUTES.map((attr) => {
                      const isChecked = selectedEditAttrs.includes(attr);
                      return (
                        <label
                          key={attr}
                          onClick={(e) => {
                            e.preventDefault();
                            handleToggleEditAttrSelection(attr);
                          }}
                          style={{
                            display: "flex",
                            alignItems: "center",
                            gap: 10,
                            cursor: "pointer",
                            userSelect: "none",
                          }}
                        >
                          <span
                            style={{
                              width: 20,
                              height: 20,
                              borderRadius: 3,
                              border: isChecked ? "1.5px solid #237868" : "1px solid #E5E7EB",
                              background: isChecked ? "#237868" : "#FFFFFF",
                              display: "inline-flex",
                              alignItems: "center",
                              justifyContent: "center",
                              flexShrink: 0,
                              transition: "all 0.12s ease",
                            }}
                          >
                            {isChecked && (
                              <svg
                                width="12"
                                height="12"
                                viewBox="0 0 24 24"
                                fill="none"
                                stroke="#FFFFFF"
                                strokeWidth="3"
                              >
                                <polyline
                                  points="20 6 9 17 4 12"
                                  strokeLinecap="round"
                                  strokeLinejoin="round"
                                />
                              </svg>
                            )}
                          </span>
                          <span style={{ fontSize: 13.5, fontWeight: 500, color: "#1F2937" }}>
                            {attr}
                          </span>
                        </label>
                      );
                    })}
                  </div>
                </div>

                {/* Step 1 Footer: Cancel & Next */}
                <div
                  style={{
                    borderTop: "1px solid #F3F4F6",
                    padding: "16px 32px",
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                  }}
                >
                  <button
                    type="button"
                    onClick={() => setActiveModal(null)}
                    style={{
                      minWidth: 145,
                      height: 40,
                      borderRadius: 5,
                      border: "1px solid #E5E7EB",
                      background: "#FFFFFF",
                      color: "#1F2937",
                      fontSize: 14,
                      fontWeight: 600,
                      cursor: "pointer",
                    }}
                  >
                    Cancel
                  </button>

                  <button
                    type="button"
                    disabled={selectedEditAttrs.length === 0}
                    onClick={() => {
                      if (selectedEditAttrs.length === 0) return;
                      setIsEditConfirmedSure(false);
                      setEditAttrStep(2);
                    }}
                    style={{
                      minWidth: 145,
                      height: 40,
                      borderRadius: 5,
                      border: "none",
                      background: selectedEditAttrs.length > 0 ? "#1B2422" : "#D1D5DB",
                      color: "#FFFFFF",
                      fontSize: 14,
                      fontWeight: 600,
                      cursor: selectedEditAttrs.length > 0 ? "pointer" : "not-allowed",
                    }}
                  >
                    Next
                  </button>
                </div>
              </>
            ) : (
              /* ── STEP 2: Edit selected attributes for N products ── */
              <div style={{ padding: "28px 32px 26px" }}>
                <h2
                  style={{
                    margin: "0 0 24px 0",
                    fontSize: 20,
                    fontWeight: 700,
                    color: "#0F172A",
                    letterSpacing: "-0.01em",
                  }}
                >
                  Edit selected attributes for {selectedProducts.length}{" "}
                  {selectedProducts.length === 1 ? "product" : "products"}
                </h2>

                <div
                  style={{
                    maxHeight: 370,
                    overflowY: "auto",
                    display: "flex",
                    flexDirection: "column",
                    gap: 18,
                    paddingRight: 4,
                  }}
                >
                  {selectedEditAttrs.map((attr) => {
                    const isTextarea = TEXTAREA_EDIT_ATTRS.has(attr);
                    const isChipField = CHIP_TAG_EDIT_ATTRS.has(attr);
                    const chips = editAttrChips[attr] || [];
                    const val = editAttrValues[attr] || "";

                    return (
                      <div
                        key={attr}
                        style={{
                          display: "flex",
                          alignItems: "flex-start",
                          gap: 16,
                        }}
                      >
                        <div
                          style={{
                            width: 175,
                            flexShrink: 0,
                            paddingTop: 10,
                            fontSize: 14.5,
                            fontWeight: 500,
                            color: "#1F2937",
                          }}
                        >
                          {attr}
                        </div>

                        <div style={{ flex: 1, minWidth: 0 }}>
                          {isTextarea ? (
                            <textarea
                              rows={2}
                              value={val}
                              onChange={(e) =>
                                setEditAttrValues((prev) => ({
                                  ...prev,
                                  [attr]: e.target.value,
                                }))
                              }
                              style={{
                                width: "100%",
                                minHeight: 64,
                                padding: "10px 12px",
                                borderRadius: 4,
                                border: "1px solid #D1D5DB",
                                fontSize: 14,
                                color: "#111827",
                                fontFamily: "inherit",
                                resize: "vertical",
                                boxSizing: "border-box",
                                outline: "none",
                              }}
                            />
                          ) : isChipField ? (
                            <div
                              style={{
                                width: "100%",
                                minHeight: 42,
                                padding: "5px 10px",
                                borderRadius: 4,
                                border: "1px solid #D1D5DB",
                                background: "#FFFFFF",
                                display: "flex",
                                flexWrap: "wrap",
                                alignItems: "center",
                                gap: 6,
                                boxSizing: "border-box",
                              }}
                            >
                              {chips.map((chip) => (
                                <span
                                  key={chip}
                                  style={{
                                    display: "inline-flex",
                                    alignItems: "center",
                                    gap: 5,
                                    padding: "3px 8px",
                                    borderRadius: 4,
                                    background: "#F1F2F4",
                                    color: "#1F2937",
                                    fontSize: 13.5,
                                  }}
                                >
                                  <span>{chip}</span>
                                  <button
                                    type="button"
                                    onClick={() => handleRemoveChipForAttr(attr, chip)}
                                    style={{
                                      border: "none",
                                      background: "none",
                                      padding: 0,
                                      cursor: "pointer",
                                      color: "#6B7280",
                                      fontSize: 13,
                                      lineHeight: 1,
                                    }}
                                  >
                                    ×
                                  </button>
                                </span>
                              ))}
                              <input
                                type="text"
                                value={val}
                                placeholder={chips.length === 0 ? "Type and press Enter..." : ""}
                                onChange={(e) =>
                                  setEditAttrValues((prev) => ({
                                    ...prev,
                                    [attr]: e.target.value,
                                  }))
                                }
                                onKeyDown={(e) => {
                                  if (e.key === "Enter" || e.key === ",") {
                                    e.preventDefault();
                                    handleAddChipForAttr(attr, val);
                                  } else if (
                                    e.key === "Backspace" &&
                                    val === "" &&
                                    chips.length > 0
                                  ) {
                                    handleRemoveChipForAttr(attr, chips[chips.length - 1]);
                                  }
                                }}
                                onBlur={() => {
                                  if (val.trim()) handleAddChipForAttr(attr, val);
                                }}
                                style={{
                                  flex: 1,
                                  minWidth: 90,
                                  height: 28,
                                  border: "none",
                                  outline: "none",
                                  fontSize: 14,
                                  color: "#111827",
                                }}
                              />
                            </div>
                          ) : (
                            <input
                              type="text"
                              value={val}
                              placeholder={
                                attr === "Size (CM)"
                                  ? "e.g. 120 x 60 x 75"
                                  : attr === "Selling Price"
                                  ? "e.g. 185"
                                  : ""
                              }
                              onChange={(e) =>
                                setEditAttrValues((prev) => ({
                                  ...prev,
                                  [attr]: e.target.value,
                                }))
                              }
                              style={{
                                width: "100%",
                                height: 42,
                                padding: "0 12px",
                                borderRadius: 4,
                                border: "1px solid #D1D5DB",
                                fontSize: 14,
                                color: "#111827",
                                boxSizing: "border-box",
                                outline: "none",
                              }}
                            />
                          )}
                        </div>

                        <button
                          type="button"
                          title="Remove attribute"
                          onClick={() => handleRemoveSelectedEditAttrRow(attr)}
                          style={{
                            border: "none",
                            background: "none",
                            padding: "10px 4px 0",
                            fontSize: 18,
                            lineHeight: 1,
                            color: "#374151",
                            cursor: "pointer",
                          }}
                        >
                          ×
                        </button>
                      </div>
                    );
                  })}
                </div>

                {/* Grey Confirmation Box ("Yes, I am sure") */}
                <div
                  style={{
                    marginTop: 24,
                    background: "#F4F5F4",
                    borderRadius: 4,
                    padding: "18px 22px",
                  }}
                >
                  <div style={{ fontSize: 13, fontWeight: 600, color: "#1F2937" }}>
                    Are you sure you want to continue? All above values will replace existing
                  </div>

                  <label
                    onClick={(e) => {
                      e.preventDefault();
                      setIsEditConfirmedSure((v) => !v);
                    }}
                    style={{
                      marginTop: 12,
                      display: "inline-flex",
                      alignItems: "center",
                      gap: 10,
                      cursor: "pointer",
                      userSelect: "none",
                    }}
                  >
                    <span
                      style={{
                        width: 20,
                        height: 20,
                        borderRadius: 3,
                        border: isEditConfirmedSure ? "1.5px solid #1E8572" : "1.5px solid #D1D5DB",
                        background: isEditConfirmedSure ? "#1E8572" : "#FFFFFF",
                        display: "inline-flex",
                        alignItems: "center",
                        justifyContent: "center",
                      }}
                    >
                      {isEditConfirmedSure && (
                        <svg
                          width="12"
                          height="12"
                          viewBox="0 0 24 24"
                          fill="none"
                          stroke="#FFFFFF"
                          strokeWidth="3"
                        >
                          <polyline
                            points="20 6 9 17 4 12"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                          />
                        </svg>
                      )}
                    </span>
                    <span style={{ fontSize: 13.5, color: "#4B5563" }}>Yes, I am sure</span>
                  </label>
                </div>

                {/* Step 2 Footer: Previous & strictly gated Done */}
                <div
                  style={{
                    marginTop: 20,
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                  }}
                >
                  <button
                    type="button"
                    onClick={() => {
                      setIsEditConfirmedSure(false);
                      setEditAttrStep(1);
                    }}
                    style={{
                      height: 40,
                      padding: "0 18px",
                      borderRadius: 5,
                      border: "1px solid #E5E7EB",
                      background: "#FFFFFF",
                      color: "#1F2937",
                      fontSize: 14,
                      fontWeight: 600,
                      cursor: "pointer",
                    }}
                  >
                    Previous
                  </button>

                  <button
                    type="button"
                    disabled={!isEditConfirmedSure || isSavingBulkEdit}
                    onClick={handleApplyEditAttributes}
                    style={{
                      height: 40,
                      padding: "0 22px",
                      borderRadius: 5,
                      border: "none",
                      background: isEditConfirmedSure ? "#1E8572" : "#D1D5DB",
                      color: isEditConfirmedSure ? "#FFFFFF" : "#9CA3AF",
                      fontSize: 14,
                      fontWeight: 600,
                      cursor: isEditConfirmedSure && !isSavingBulkEdit ? "pointer" : "not-allowed",
                      transition: "all 0.15s ease",
                    }}
                  >
                    {isSavingBulkEdit ? "Saving..." : "Done"}
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ========================================================================
          MODAL 3: MODIFY ON TABLE (SPREADSHEET BULK EDITOR)
          ======================================================================== */}
      {activeModal === "modify_table" && (
        <div style={modalBackdropStyle} onClick={() => setActiveModal(null)}>
          <div
            style={{
              ...modalBoxStyle,
              maxWidth: "96vw",
              width: 1380,
              maxHeight: "90vh",
              display: "flex",
              flexDirection: "column",
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <div style={modalHeaderStyle}>
              <div>
                <h3 style={{ margin: 0, fontSize: 17, fontWeight: 700 }}>
                  Modify on Table ({tableRows.length} selected product{tableRows.length === 1 ? "" : "s"})
                </h3>
                <div style={{ fontSize: 12, color: "#6B7280", marginTop: 2 }}>
                  Edit specifications directly across rows. Changing L, W, or H automatically updates CBM.
                </div>
              </div>
              <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                <button type="button" onClick={() => setActiveModal(null)} style={secondaryBtnStyle}>
                  Cancel
                </button>
                <button type="button" onClick={handleSaveModifyOnTable} style={primaryBtnStyle}>
                  Save All Changes
                </button>
              </div>
            </div>

            <div style={{ overflow: "auto", flex: 1, padding: "14px 18px" }}>
              <table
                className="sw-exact-table"
                data-no-enhance="true"
                style={{ width: "100%", borderCollapse: "collapse", minWidth: 1520 }}
              >
                <thead>
                  <tr style={{ background: "#EAEBE4", textAlign: "left" }}>
                    {[
                      "Photo",
                      "ID / Item Code",
                      "Buyer Code",
                      "Product Name",
                      "Category",
                      "Sub Category",
                      "L (cm)",
                      "W (cm)",
                      "H (cm)",
                      "CBM",
                      "Material",
                      "Finish",
                      "FOB ($)",
                      "MOQ",
                      "Description",
                    ].map((col) => (
                      <th
                        key={col}
                        style={{
                          padding: "10px 8px",
                          fontSize: 12,
                          fontWeight: 700,
                          color: "#374151",
                          whiteSpace: "nowrap",
                        }}
                      >
                        {col}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {tableRows.map((row) => (
                    <tr key={row.id} style={{ borderBottom: "1px solid #E5E7EB" }}>
                      <td style={{ padding: "8px 6px", width: 72 }}>
                        <label
                          title="Click to replace photo"
                          style={{
                            width: 52,
                            height: 52,
                            borderRadius: 6,
                            border: "1px solid #D1D5DB",
                            display: "flex",
                            alignItems: "center",
                            justifyContent: "center",
                            overflow: "hidden",
                            cursor: "pointer",
                            background: "#FFFFFF",
                            position: "relative",
                          }}
                        >
                          <img
                            src={row.image || FALLBACK_IMG}
                            alt={row.sku}
                            style={{ maxWidth: "100%", maxHeight: "100%", objectFit: "contain" }}
                          />
                          <input
                            type="file"
                            accept="image/*"
                            style={{ display: "none" }}
                            onChange={async (e) => {
                              const file = e.target.files?.[0];
                              if (!file) return;
                              setUploadingRowPhotoId(row.id);
                              const url = await uploadSinglePhoto(file);
                              if (url) handleUpdateTableRow(row.id, "image", url);
                              setUploadingRowPhotoId(null);
                              e.target.value = "";
                            }}
                          />
                          {uploadingRowPhotoId === row.id && (
                            <span
                              style={{
                                position: "absolute",
                                inset: 0,
                                background: "rgba(255,255,255,0.8)",
                                fontSize: 10,
                                display: "flex",
                                alignItems: "center",
                                justifyContent: "center",
                                fontWeight: 700,
                              }}
                            >
                              ...
                            </span>
                          )}
                        </label>
                      </td>
                      <td style={tableCellStyle}>
                        <input
                          type="text"
                          value={row.sku}
                          onChange={(e) => handleUpdateTableRow(row.id, "sku", e.target.value)}
                          style={{ ...cellInputStyle, width: 105, fontWeight: 600 }}
                        />
                      </td>
                      <td style={tableCellStyle}>
                        <input
                          type="text"
                          value={row.buyerCode}
                          onChange={(e) => handleUpdateTableRow(row.id, "buyerCode", e.target.value)}
                          style={{ ...cellInputStyle, width: 95 }}
                        />
                      </td>
                      <td style={tableCellStyle}>
                        <input
                          type="text"
                          value={row.name}
                          onChange={(e) => handleUpdateTableRow(row.id, "name", e.target.value)}
                          style={{ ...cellInputStyle, width: 165 }}
                        />
                      </td>
                      <td style={tableCellStyle}>
                        <input
                          type="text"
                          value={row.category}
                          onChange={(e) => handleUpdateTableRow(row.id, "category", e.target.value)}
                          style={{ ...cellInputStyle, width: 105 }}
                        />
                      </td>
                      <td style={tableCellStyle}>
                        <input
                          type="text"
                          value={row.subCategory}
                          onChange={(e) => handleUpdateTableRow(row.id, "subCategory", e.target.value)}
                          style={{ ...cellInputStyle, width: 110 }}
                        />
                      </td>
                      <td style={tableCellStyle}>
                        <input
                          type="number"
                          step="0.1"
                          value={row.l}
                          onChange={(e) => handleUpdateTableRow(row.id, "l", e.target.value)}
                          style={{ ...cellInputStyle, width: 64 }}
                        />
                      </td>
                      <td style={tableCellStyle}>
                        <input
                          type="number"
                          step="0.1"
                          value={row.w}
                          onChange={(e) => handleUpdateTableRow(row.id, "w", e.target.value)}
                          style={{ ...cellInputStyle, width: 64 }}
                        />
                      </td>
                      <td style={tableCellStyle}>
                        <input
                          type="number"
                          step="0.1"
                          value={row.h}
                          onChange={(e) => handleUpdateTableRow(row.id, "h", e.target.value)}
                          style={{ ...cellInputStyle, width: 64 }}
                        />
                      </td>
                      <td style={tableCellStyle}>
                        <input
                          type="number"
                          step="0.001"
                          value={row.cbm}
                          onChange={(e) => handleUpdateTableRow(row.id, "cbm", e.target.value)}
                          style={{ ...cellInputStyle, width: 72, background: "#F9FAFB" }}
                        />
                      </td>
                      <td style={tableCellStyle}>
                        <input
                          type="text"
                          value={row.material}
                          onChange={(e) => handleUpdateTableRow(row.id, "material", e.target.value)}
                          style={{ ...cellInputStyle, width: 120 }}
                        />
                      </td>
                      <td style={tableCellStyle}>
                        <input
                          type="text"
                          value={row.woodFinish}
                          onChange={(e) => handleUpdateTableRow(row.id, "woodFinish", e.target.value)}
                          style={{ ...cellInputStyle, width: 110 }}
                        />
                      </td>
                      <td style={tableCellStyle}>
                        <input
                          type="number"
                          step="0.01"
                          value={row.fobPriceUsd}
                          onChange={(e) => handleUpdateTableRow(row.id, "fobPriceUsd", e.target.value)}
                          style={{ ...cellInputStyle, width: 80 }}
                        />
                      </td>
                      <td style={tableCellStyle}>
                        <input
                          type="number"
                          value={row.moq}
                          onChange={(e) => handleUpdateTableRow(row.id, "moq", e.target.value)}
                          style={{ ...cellInputStyle, width: 62 }}
                        />
                      </td>
                      <td style={tableCellStyle}>
                        <input
                          type="text"
                          value={row.description}
                          onChange={(e) => handleUpdateTableRow(row.id, "description", e.target.value)}
                          style={{ ...cellInputStyle, width: 185 }}
                        />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================
          MODAL 4: DELETE PRODUCTS
          ======================================================================== */}
      {activeModal === "delete_products" && (
        <div style={modalBackdropStyle} onClick={() => setActiveModal(null)}>
          <div style={{ ...modalBoxStyle, maxWidth: 460 }} onClick={(e) => e.stopPropagation()}>
            <div style={modalHeaderStyle}>
              <h3 style={{ margin: 0, fontSize: 17, fontWeight: 700, color: "#B91C1C" }}>
                Delete {selectedProducts.length} Product{selectedProducts.length === 1 ? "" : "s"}?
              </h3>
              <button type="button" onClick={() => setActiveModal(null)} style={closeBtnStyle}>
                ×
              </button>
            </div>

            <div style={{ padding: "18px 22px", fontSize: 13.5, color: "#374151", lineHeight: 1.55 }}>
              Are you sure you want to permanently delete{" "}
              <strong>
                {selectedProducts.length} selected product{selectedProducts.length === 1 ? "" : "s"}
              </strong>
              ?
              <div
                style={{
                  marginTop: 12,
                  padding: "10px 12px",
                  borderRadius: 8,
                  background: "#FEF2F2",
                  border: "1px solid #FECACA",
                  fontSize: 12.5,
                  color: "#991B1B",
                  maxHeight: 96,
                  overflowY: "auto",
                }}
              >
                IDs:{" "}
                {selectedProducts
                  .slice(0, 20)
                  .map((p) => p.sku || p.id)
                  .join(", ")}
                {selectedProducts.length > 20 ? ` +${selectedProducts.length - 20} more` : ""}
              </div>
            </div>

            <div style={modalFooterStyle}>
              <button type="button" onClick={() => setActiveModal(null)} style={secondaryBtnStyle}>
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmBulkDelete}
                style={{ ...primaryBtnStyle, background: "#DC2626" }}
              >
                Delete Products
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================
          DRAWER 5: SELECT LABEL (SOURCEWIZ RIGHT SLIDE-OVER DRAWER)
          ======================================================================== */}
      {activeModal === "download_label" && (
        <div
          style={{
            position: "fixed",
            inset: 0,
            background: "rgba(17, 24, 39, 0.36)",
            zIndex: 1050,
            display: "flex",
            justifyContent: "flex-end",
          }}
          onClick={() => setActiveModal(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{
              width:
                selectedLabelFormat === "details_qr" || selectedLabelFormat === "image_details_qr"
                  ? 920
                  : 448,
              maxWidth: "96vw",
              height: "100vh",
              background: "#FFFFFF",
              boxShadow: "-10px 0 32px rgba(15, 23, 42, 0.14)",
              display: "flex",
              flexDirection: "column",
              transition: "width 0.18s ease",
            }}
          >
            {/* Main Scrollable Drawer Body */}
            <div
              style={{
                flex: 1,
                overflowY: "auto",
                padding: "24px 24px 20px",
                display: "flex",
                gap: 24,
                alignItems: "flex-start",
              }}
            >
              {/* Left Column: Select label + 3 format cards */}
              <div
                style={{
                  width:
                    selectedLabelFormat === "details_qr" || selectedLabelFormat === "image_details_qr"
                      ? 410
                      : "100%",
                  flexShrink: 0,
                }}
              >
                <div style={{ fontSize: 18, fontWeight: 600, color: "#1F2937" }}>Select label</div>
                <div style={{ fontSize: 13.5, color: "#4B5563", marginTop: 6 }}>
                  Customize attributes you want to show on Label
                </div>

                <div style={{ fontSize: 12, color: "#4B5563", marginTop: 22, marginBottom: 10 }}>
                  3 formats available
                </div>

                <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
                  {[
                    {
                      id: "only_qr" as LabelFormatType,
                      title: "Only QR Code & ID",
                      bullets: ["Size - 0.98 X 1.18 inch", "no attributes can be added"],
                      hasAttributes: false,
                      miniType: "only_qr" as const,
                    },
                    {
                      id: "details_qr" as LabelFormatType,
                      title: "Details with QR Code & ID",
                      bullets: [
                        "Size - 3.34 x 2.36 inch to 3.34 x 4.92 inch",
                        "Upto 9 attributes can be added",
                      ],
                      hasAttributes: true,
                      miniType: "details" as const,
                    },
                    {
                      id: "image_details_qr" as LabelFormatType,
                      title: "QR Code, ID, Image & Details",
                      bullets: [
                        "Size - 3.34 x 2.36 inch to 3.34 x 4.92 inch",
                        "Upto 9 attributes can be added",
                      ],
                      hasAttributes: true,
                      miniType: "image_details" as const,
                    },
                  ].map((fmt) => {
                    const isSelected = selectedLabelFormat === fmt.id;
                    return (
                      <div
                        key={fmt.id}
                        onClick={() => setSelectedLabelFormat(fmt.id)}
                        style={{
                          display: "grid",
                          gridTemplateColumns: "1fr 124px",
                          border: isSelected ? "1.25px solid #237868" : "1px solid #C8CDD3",
                          borderRadius: 8,
                          background: isSelected ? "#EFF8F6" : "#FFFFFF",
                          cursor: "pointer",
                          overflow: "hidden",
                          transition: "all 0.15s ease",
                        }}
                      >
                        {/* Left Info Section */}
                        <div style={{ padding: "16px 16px 16px 18px" }}>
                          <div
                            style={{
                              display: "flex",
                              alignItems: "center",
                              gap: 7,
                              fontSize: 15,
                              fontWeight: 600,
                              color: "#374151",
                              marginBottom: 10,
                            }}
                          >
                            <span>{fmt.title}</span>
                            {isSelected && (
                              <span
                                style={{
                                  width: 18,
                                  height: 18,
                                  borderRadius: "50%",
                                  background: "#1E7E6C",
                                  display: "inline-flex",
                                  alignItems: "center",
                                  justifyContent: "center",
                                  flexShrink: 0,
                                }}
                              >
                                <svg
                                  width="11"
                                  height="11"
                                  viewBox="0 0 24 24"
                                  fill="none"
                                  stroke="#FFFFFF"
                                  strokeWidth="3"
                                >
                                  <polyline
                                    points="20 6 9 17 4 12"
                                    strokeLinecap="round"
                                    strokeLinejoin="round"
                                  />
                                </svg>
                              </span>
                            )}
                          </div>

                          <ul
                            style={{
                              margin: 0,
                              paddingLeft: 16,
                              color: "#6B7280",
                              fontSize: 13,
                              lineHeight: 1.55,
                            }}
                          >
                            {fmt.bullets.map((b) => (
                              <li key={b} style={{ marginBottom: 2 }}>
                                {b}
                              </li>
                            ))}
                          </ul>

                          {isSelected && fmt.hasAttributes && (
                            <div
                              style={{
                                marginTop: 10,
                                display: "inline-flex",
                                alignItems: "center",
                                gap: 5,
                                fontSize: 13,
                                fontWeight: 600,
                                color: "#374151",
                              }}
                            >
                              <span>Change attributes</span>
                              <span style={{ color: "#1E7E6C", fontWeight: 700, fontSize: 15 }}>›</span>
                            </div>
                          )}
                        </div>

                        {/* Right Miniature Thumbnail + Eye Button */}
                        <div
                          style={{
                            borderLeft: isSelected ? "1px solid #86BDB2" : "1px solid #D1D5DB",
                            background: isSelected ? "#EFF8F6" : "#FAFAFA",
                            position: "relative",
                            padding: "10px 12px",
                            display: "flex",
                            alignItems: "flex-start",
                            justifyContent: "flex-start",
                          }}
                        >
                          {/* Miniature Label Graphic */}
                          {fmt.miniType === "only_qr" ? (
                            <div
                              style={{
                                width: 60,
                                height: 70,
                                background: "#FFFFFF",
                                borderRadius: 4,
                                border: "1px solid #EAECEF",
                                boxShadow: "0 4px 0 #BDBDBD, 0 2px 6px rgba(0,0,0,0.08)",
                                padding: "6px 8px",
                                display: "flex",
                                flexDirection: "column",
                                alignItems: "center",
                                justifyContent: "space-between",
                              }}
                            >
                              <div
                                style={{
                                  width: "100%",
                                  background: "#EDEDED",
                                  borderRadius: 2,
                                  fontSize: 5.5,
                                  fontWeight: 700,
                                  color: "#737373",
                                  textAlign: "center",
                                  padding: "2px 0",
                                }}
                              >
                                PRODUCT ID
                              </div>
                              <svg width="34" height="34" viewBox="0 0 24 24" fill="none">
                                <rect x="2" y="2" width="8" height="8" rx="1" stroke="#BFBFBF" strokeWidth="2.4" />
                                <rect x="14" y="2" width="8" height="8" rx="1" stroke="#BFBFBF" strokeWidth="2.4" />
                                <rect x="2" y="14" width="8" height="8" rx="1" stroke="#BFBFBF" strokeWidth="2.4" />
                                <path d="M14 14h3v3h-3zM19 19h3v3h-3zM19 14h3v3h-3zM14 19h3v3h-3z" fill="#BFBFBF" />
                              </svg>
                            </div>
                          ) : (
                            <div
                              style={{
                                width: 62,
                                height: 74,
                                background: "#FFFFFF",
                                borderRadius: 4,
                                border: "1px solid #EAECEF",
                                boxShadow: "0 4px 0 #BDBDBD, 0 2px 6px rgba(0,0,0,0.08)",
                                padding: "6px 6px",
                                display: "flex",
                                flexDirection: "column",
                                justifyContent: "space-between",
                              }}
                            >
                              <div style={{ display: "flex", justifyContent: "space-between", gap: 4 }}>
                                <div style={{ display: "flex", flexDirection: "column", gap: 3 }}>
                                  <div
                                    style={{
                                      fontSize: 4.5,
                                      fontWeight: 800,
                                      color: "#8C8C8C",
                                      lineHeight: 1.1,
                                    }}
                                  >
                                    COMPANY
                                    <br />
                                    NAME
                                  </div>
                                  <div
                                    style={{
                                      background: "#EDEDED",
                                      borderRadius: 2,
                                      fontSize: 5,
                                      fontWeight: 700,
                                      color: "#737373",
                                      padding: "2px 4px",
                                      textAlign: "center",
                                    }}
                                  >
                                    ID
                                  </div>
                                </div>
                                <svg width="24" height="24" viewBox="0 0 24 24" fill="none">
                                  <rect x="2" y="2" width="8" height="8" rx="1" stroke="#BFBFBF" strokeWidth="2.4" />
                                  <rect x="14" y="2" width="8" height="8" rx="1" stroke="#BFBFBF" strokeWidth="2.4" />
                                  <rect x="2" y="14" width="8" height="8" rx="1" stroke="#BFBFBF" strokeWidth="2.4" />
                                  <path d="M14 14h3v3h-3zM19 19h3v3h-3zM19 14h3v3h-3z" fill="#BFBFBF" />
                                </svg>
                              </div>
                              <div style={{ display: "flex", flexDirection: "column", gap: 3, marginTop: 4 }}>
                                <div style={{ height: 2.5, background: "#E0E0E0", borderRadius: 2 }} />
                                <div style={{ height: 2.5, background: "#E0E0E0", borderRadius: 2 }} />
                                <div style={{ height: 2.5, width: "75%", background: "#E0E0E0", borderRadius: 2 }} />
                              </div>
                            </div>
                          )}

                          {/* Top-Right Eye Preview Circle */}
                          <button
                            type="button"
                            title="Preview label format"
                            onClick={(e) => {
                              e.stopPropagation();
                              setPreviewLabelFormat((curr) => (curr === fmt.id ? null : fmt.id));
                            }}
                            style={{
                              position: "absolute",
                              top: 10,
                              right: 10,
                              width: 26,
                              height: 26,
                              borderRadius: "50%",
                              border: "none",
                              background: "#6B7280",
                              color: "#FFFFFF",
                              display: "flex",
                              alignItems: "center",
                              justifyContent: "center",
                              cursor: "pointer",
                              padding: 0,
                            }}
                          >
                            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#FFFFFF" strokeWidth="2">
                              <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7Z" />
                              <circle cx="12" cy="12" r="3" />
                            </svg>
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* Eye Quick-Preview Card (if Eye button was clicked) */}
                {previewLabelFormat && selectedProducts[0] && (
                  <div
                    style={{
                      marginTop: 16,
                      padding: "12px 14px",
                      borderRadius: 8,
                      border: "1px solid #D1D5DB",
                      background: "#F9FAFB",
                    }}
                  >
                    <div
                      style={{
                        display: "flex",
                        justifyContent: "space-between",
                        alignItems: "center",
                        marginBottom: 8,
                        fontSize: 12,
                        fontWeight: 600,
                        color: "#374151",
                      }}
                    >
                      <span>
                        Sample Preview —{" "}
                        {previewLabelFormat === "only_qr"
                          ? "Only QR Code & ID"
                          : previewLabelFormat === "details_qr"
                          ? "Details with QR Code & ID"
                          : "QR Code, ID, Image & Details"}
                      </span>
                      <button
                        type="button"
                        onClick={() => setPreviewLabelFormat(null)}
                        style={{ background: "none", border: "none", cursor: "pointer", fontSize: 15 }}
                      >
                        ×
                      </button>
                    </div>
                    <div
                      style={{
                        background: "#FFFFFF",
                        border: "1.5px dotted #111111",
                        borderRadius: 2,
                        padding: 12,
                        display: "flex",
                        flexDirection: "column",
                        gap: 8,
                      }}
                    >
                      {previewLabelFormat === "only_qr" ? (
                        <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 6 }}>
                          <span
                            style={{
                              fontSize: 11,
                              fontWeight: 700,
                              color: "#000000",
                            }}
                          >
                            {getLabelProductSkuDisplay(selectedProducts[0])}
                          </span>
                          <div
                            dangerouslySetInnerHTML={{
                              __html: renderQrSvgMarkup(
                                `${window.location.origin}/admin/sourcewiz/products/${encodeURIComponent(
                                  selectedProducts[0].sku || selectedProducts[0].id
                                )}`,
                                68
                              ),
                            }}
                          />
                        </div>
                      ) : (
                        <>
                          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 10 }}>
                            <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                              <span style={{ fontSize: 12, fontWeight: 700, color: "#000000" }}>
                                Laxmi Ideal Interiors
                              </span>
                              {previewLabelFormat === "image_details_qr" ? (
                                <img
                                  src={extractProductGalleryUrls(selectedProducts[0])[0] || FALLBACK_IMG}
                                  alt="preview"
                                  style={{
                                    width: 56,
                                    height: 56,
                                    objectFit: "contain",
                                    border: "1px solid #ECECEC",
                                    padding: 2,
                                  }}
                                />
                              ) : (
                                <span style={{ fontSize: 10.5, color: "#6B7280", lineHeight: 1.35, maxWidth: 145 }}>
                                  Scan the QR code to view more product details
                                </span>
                              )}
                            </div>
                            <div
                              dangerouslySetInnerHTML={{
                                __html: renderQrSvgMarkup(
                                  `${window.location.origin}/admin/sourcewiz/products/${encodeURIComponent(
                                    selectedProducts[0].sku || selectedProducts[0].id
                                  )}`,
                                  74
                                ),
                              }}
                            />
                          </div>
                          <div
                            style={{
                              borderTop: "1px solid #D4D4D8",
                              paddingTop: 8,
                              fontSize: 11,
                              display: "flex",
                              flexDirection: "column",
                              gap: 5,
                            }}
                          >
                            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
                              <span style={{ color: "#666666" }}>Product ID</span>
                              <strong style={{ color: "#111111" }}>
                                {getLabelProductSkuDisplay(selectedProducts[0])}
                              </strong>
                            </div>
                            {(previewLabelFormat === "details_qr" ? detailsQrAttrs : imageDetailsQrAttrs).map(
                              (a) => (
                                <div key={a} style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
                                  <span style={{ color: "#666666" }}>{a}</span>
                                  <strong style={{ color: "#111111" }}>
                                    {getLabelAttributeValue(selectedProducts[0], a)}
                                  </strong>
                                </div>
                              )
                            )}
                          </div>
                          <div
                            style={{
                              borderTop: "1px solid #D4D4D8",
                              paddingTop: 6,
                              marginTop: 2,
                              display: "flex",
                              alignItems: "center",
                              gap: 4,
                              fontSize: 10,
                              color: "#4B5563",
                            }}
                          >
                            <span>powered by</span>
                            <span
                              style={{
                                width: 11,
                                height: 11,
                                borderRadius: 2,
                                background: "#2E7D5B",
                                color: "#FFFFFF",
                                fontSize: 7,
                                fontWeight: 800,
                                display: "inline-flex",
                                alignItems: "center",
                                justifyContent: "center",
                              }}
                            >
                              ⚡
                            </span>
                            <strong style={{ color: "#000000" }}>Sourcewiz</strong>
                          </div>
                        </>
                      )}
                    </div>
                  </div>
                )}
              </div>

              {/* Right Column: Attribute Selection Panel (Shown for Format 2 & Format 3) */}
              {(selectedLabelFormat === "details_qr" || selectedLabelFormat === "image_details_qr") && (
                <div
                  style={{
                    flex: 1,
                    minWidth: 380,
                    background: "#F5F6F7",
                    borderRadius: 8,
                    padding: "22px 26px 26px",
                  }}
                >
                  <div
                    style={{
                      fontSize: 15,
                      fontWeight: 600,
                      color: "#374151",
                      marginBottom: 20,
                    }}
                  >
                    You can select upto 9 attributes only
                  </div>

                  <div
                    style={{
                      display: "grid",
                      gridTemplateColumns: "1fr 1fr",
                      rowGap: 15,
                      columnGap: 24,
                    }}
                  >
                    {LABEL_ATTRIBUTES_GRID.map((attr) => {
                      const isChecked = activeLabelAttrs.includes(attr);
                      const limitReached = !isChecked && activeLabelAttrs.length >= 9;
                      return (
                        <label
                          key={attr}
                          onClick={(e) => {
                            e.preventDefault();
                            handleToggleLabelAttr(attr);
                          }}
                          style={{
                            display: "flex",
                            alignItems: "center",
                            gap: 10,
                            cursor: limitReached ? "not-allowed" : "pointer",
                            opacity: limitReached ? 0.55 : 1,
                            userSelect: "none",
                          }}
                        >
                          <span
                            style={{
                              width: 20,
                              height: 20,
                              borderRadius: 4,
                              border: isChecked ? "1.5px solid #237868" : "1px solid #E5E7EB",
                              background: isChecked ? "#237868" : "#FFFFFF",
                              display: "inline-flex",
                              alignItems: "center",
                              justifyContent: "center",
                              flexShrink: 0,
                              transition: "all 0.12s ease",
                            }}
                          >
                            {isChecked && (
                              <svg
                                width="12"
                                height="12"
                                viewBox="0 0 24 24"
                                fill="none"
                                stroke="#FFFFFF"
                                strokeWidth="3"
                              >
                                <polyline
                                  points="20 6 9 17 4 12"
                                  strokeLinecap="round"
                                  strokeLinejoin="round"
                                />
                              </svg>
                            )}
                          </span>
                          <span
                            style={{
                              fontSize: 13.5,
                              fontWeight: 500,
                              color: "#1F2937",
                              lineHeight: 1.3,
                            }}
                          >
                            {attr}
                          </span>
                        </label>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>

            {/* Bottom Fixed Action Bar: Set as default  <--->  Download Label */}
            <div
              style={{
                borderTop: "1px solid #E5E7EB",
                padding: "14px 24px",
                background: "#FFFFFF",
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                gap: 12,
              }}
            >
              <button
                type="button"
                onClick={() => setSetAsDefaultLabel((v) => !v)}
                style={{
                  height: 42,
                  padding: "0 18px",
                  borderRadius: 6,
                  border: "1px solid #EAECEF",
                  background: "#FFFFFF",
                  display: "inline-flex",
                  alignItems: "center",
                  gap: 10,
                  cursor: "pointer",
                  fontSize: 13.5,
                  fontWeight: 600,
                  color: "#374151",
                }}
              >
                <span
                  style={{
                    width: 20,
                    height: 20,
                    borderRadius: 4,
                    border: setAsDefaultLabel ? "1.5px solid #237868" : "1px solid #E5E7EB",
                    background: setAsDefaultLabel ? "#237868" : "#FFFFFF",
                    display: "inline-flex",
                    alignItems: "center",
                    justifyContent: "center",
                  }}
                >
                  {setAsDefaultLabel && (
                    <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="#FFFFFF" strokeWidth="3">
                      <polyline points="20 6 9 17 4 12" strokeLinecap="round" strokeLinejoin="round" />
                    </svg>
                  )}
                </span>
                <span>Set as default</span>
              </button>

              <button
                type="button"
                disabled={!selectedLabelFormat || isDownloadingLabels}
                onClick={handlePrintLabels}
                style={{
                  height: 42,
                  padding: "0 32px",
                  borderRadius: 6,
                  border: selectedLabelFormat ? "1px solid #D1D5DB" : "1px solid #E5E7EB",
                  background: selectedLabelFormat ? "#FFFFFF" : "#F3F4F6",
                  color: selectedLabelFormat ? "#111827" : "#9CA3AF",
                  fontSize: 14,
                  fontWeight: 600,
                  cursor: selectedLabelFormat && !isDownloadingLabels ? "pointer" : "not-allowed",
                  transition: "all 0.15s ease",
                }}
              >
                {isDownloadingLabels ? "Downloading..." : "Download Label"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================
          DRAWER 6: EXPORT/IMPORT DOWNLOAD EXCEL + CREATE TEMPLATE + UPDATE IMAGES
          ======================================================================== */}
      {activeModal === "export_import" && (
        <div
          style={{
            position: "fixed",
            inset: 0,
            background: "rgba(17, 24, 39, 0.36)",
            zIndex: 1060,
            display: "flex",
            justifyContent: "flex-end",
          }}
          onClick={() => setActiveModal(null)}
        >
          {/* Hidden file input for Import Excel */}
          <input
            ref={updateExcelInputRef}
            type="file"
            accept=".xlsx,.xls,.csv"
            onChange={handleBulkUpsertExcel}
            style={{ display: "none" }}
          />

          {/* Hidden file input for Bulk Update Images */}
          <input
            ref={bulkImagesUpdateInputRef}
            type="file"
            multiple
            accept="image/*"
            onChange={handleBulkImagesFilesMatched}
            style={{ display: "none" }}
          />

          <div
            onClick={(e) => e.stopPropagation()}
            style={{
              width: exportDrawerMode === "create_template" ? 860 : 455,
              maxWidth: "96vw",
              height: "100vh",
              background: "#FFFFFF",
              boxShadow: "-10px 0 32px rgba(15, 23, 42, 0.14)",
              display: "flex",
              flexDirection: "column",
              transition: "width 0.18s ease",
            }}
          >
            {exportDrawerMode === "main" && (
              <>
                <div style={{ flex: 1, overflowY: "auto", padding: "26px 26px 20px" }}>
                  <div style={{ fontSize: 18, fontWeight: 700, color: "#111827" }}>
                    Export/Import download excel
                  </div>
                  <div style={{ fontSize: 13, color: "#6B7280", marginTop: 6 }}>
                    Export your product data and import to bulk update details
                  </div>

                  <div style={{ display: "flex", flexDirection: "column", gap: 18, marginTop: 24 }}>
                    {/* CARD 1: Import Excel */}
                    <div
                      style={{
                        border: "1px solid #EAECEF",
                        borderRadius: 10,
                        padding: "20px 22px",
                        display: "flex",
                        alignItems: "flex-start",
                        gap: 16,
                      }}
                    >
                      <div
                        style={{
                          width: 38,
                          height: 38,
                          borderRadius: "50%",
                          background: "#A4D61E",
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "center",
                          flexShrink: 0,
                        }}
                      >
                        <svg width="19" height="19" viewBox="0 0 24 24" fill="none">
                          <path
                            d="M17.5 18H8.5A4.5 4.5 0 0 1 8 9.05 6 6 0 0 1 19.6 10.5 3.75 3.75 0 0 1 17.5 18Z"
                            fill="#FFFFFF"
                          />
                          <path
                            d="M12 16v-5m0 0-2 2m2-2 2 2"
                            stroke="#A4D61E"
                            strokeWidth="2.2"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                          />
                        </svg>
                      </div>

                      <div style={{ flex: 1 }}>
                        <div style={{ fontSize: 15, fontWeight: 700, color: "#111827" }}>
                          Import Excel
                        </div>
                        <div style={{ fontSize: 13, color: "#4B5563", marginTop: 4 }}>
                          Upload excel sheet to update product data
                        </div>

                        <button
                          type="button"
                          onClick={() => updateExcelInputRef.current?.click()}
                          style={{
                            marginTop: 14,
                            height: 38,
                            padding: "0 26px",
                            borderRadius: 5,
                            border: "1px solid #82B9AE",
                            background: "#F2FAF8",
                            color: "#1E6F5F",
                            fontSize: 13.5,
                            fontWeight: 600,
                            cursor: "pointer",
                          }}
                        >
                          Upload
                        </button>
                      </div>
                    </div>

                    {/* CARD 2: Export data of N product(s) */}
                    <div
                      style={{
                        border: "1px solid #EAECEF",
                        borderRadius: 10,
                        padding: "20px 22px",
                        display: "flex",
                        alignItems: "flex-start",
                        gap: 16,
                      }}
                    >
                      <div
                        style={{
                          width: 38,
                          height: 38,
                          borderRadius: "50%",
                          background: "#0D7A68",
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "center",
                          flexShrink: 0,
                        }}
                      >
                        <svg width="19" height="19" viewBox="0 0 24 24" fill="none">
                          <path
                            d="M17.5 18H8.5A4.5 4.5 0 0 1 8 9.05 6 6 0 0 1 19.6 10.5 3.75 3.75 0 0 1 17.5 18Z"
                            fill="#FFFFFF"
                          />
                          <path
                            d="M12 11v5m0 0-2-2m2 2 2-2"
                            stroke="#0D7A68"
                            strokeWidth="2.2"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                          />
                        </svg>
                      </div>

                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div style={{ fontSize: 15, fontWeight: 700, color: "#111827" }}>
                          Export data of {exportTargetProducts.length} product(s)
                        </div>
                        <div style={{ fontSize: 13, color: "#4B5563", marginTop: 4, lineHeight: 1.5 }}>
                          Information will be downloaded as per{" "}
                          <strong style={{ fontWeight: 600, color: "#374151" }}>
                            {activeExportTemplate.name}
                          </strong>
                          .{" "}
                          <button
                            type="button"
                            onClick={handleOpenTemplatesHistory}
                            style={{
                              border: "none",
                              background: "none",
                              padding: 0,
                              color: "#1E7E6C",
                              fontSize: 13,
                              fontWeight: 600,
                              cursor: "pointer",
                            }}
                          >
                            Change template
                          </button>
                        </div>

                        {/* Amber Info Strip: Sheet will have thumbnail urls & not images */}
                        <div
                          style={{
                            marginTop: 12,
                            background: "#FEF4E6",
                            borderRadius: 4,
                            padding: "7px 10px",
                            display: "flex",
                            alignItems: "center",
                            gap: 8,
                          }}
                        >
                          <span
                            style={{
                              width: 15,
                              height: 15,
                              borderRadius: "50%",
                              background: "#F59E0B",
                              color: "#FFFFFF",
                              fontSize: 10,
                              fontWeight: 800,
                              display: "inline-flex",
                              alignItems: "center",
                              justifyContent: "center",
                              flexShrink: 0,
                            }}
                          >
                            i
                          </span>
                          <span style={{ fontSize: 12, fontWeight: 500, color: "#374151" }}>
                            Sheet will have thumbnail urls &amp; not images
                          </span>
                        </div>

                        {/* Download & Create template buttons */}
                        <div
                          style={{
                            marginTop: 14,
                            display: "grid",
                            gridTemplateColumns: "1fr 1fr",
                            gap: 10,
                          }}
                        >
                          <button
                            type="button"
                            onClick={handleDownloadTemplateExcel}
                            style={{
                              height: 38,
                              borderRadius: 5,
                              border: "1px solid #82B9AE",
                              background: "#F2FAF8",
                              color: "#1E6F5F",
                              fontSize: 13.5,
                              fontWeight: 600,
                              cursor: "pointer",
                            }}
                          >
                            Download
                          </button>

                          <button
                            type="button"
                            onClick={handleOpenTemplatesHistory}
                            style={{
                              height: 38,
                              borderRadius: 5,
                              border: "1px solid #E5E7EB",
                              background: "#FFFFFF",
                              color: "#1F2937",
                              fontSize: 13.5,
                              fontWeight: 600,
                              cursor: "pointer",
                            }}
                          >
                            Create template
                          </button>
                        </div>
                      </div>
                    </div>

                    {/* CARD 3: Update Images for N product(s) */}
                    <div
                      style={{
                        border: "1px solid #EAECEF",
                        borderRadius: 10,
                        padding: "20px 22px",
                        display: "flex",
                        alignItems: "flex-start",
                        gap: 16,
                      }}
                    >
                      <div
                        style={{
                          width: 38,
                          height: 38,
                          borderRadius: "50%",
                          background: "#4F86F7",
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "center",
                          flexShrink: 0,
                        }}
                      >
                        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#FFFFFF" strokeWidth="2">
                          <rect x="3" y="4" width="18" height="16" rx="2.5" />
                          <circle cx="8.5" cy="9.5" r="1.5" fill="#FFFFFF" />
                          <path d="m21 15-4.5-4.5L7 20" strokeLinecap="round" strokeLinejoin="round" />
                        </svg>
                      </div>

                      <div style={{ flex: 1 }}>
                        <div style={{ fontSize: 15, color: "#111827" }}>
                          <strong style={{ fontWeight: 700 }}>Update Images</strong>{" "}
                          <span style={{ fontWeight: 500 }}>
                            for {exportTargetProducts.length} product(s)
                          </span>
                        </div>
                        <div style={{ fontSize: 13, color: "#4B5563", marginTop: 4 }}>
                          Upload images to update products in bulk
                        </div>

                        <button
                          type="button"
                          onClick={() => setExportDrawerMode("update_images")}
                          style={{
                            marginTop: 14,
                            height: 38,
                            padding: "0 24px",
                            borderRadius: 5,
                            border: "1px solid #82B9AE",
                            background: "#F2FAF8",
                            color: "#1E6F5F",
                            fontSize: 13.5,
                            fontWeight: 600,
                            cursor: "pointer",
                          }}
                        >
                          Start update
                        </button>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Bottom Close Footer */}
                <div
                  style={{
                    borderTop: "1px solid #F3F4F6",
                    padding: "14px 24px",
                    display: "flex",
                    justifyContent: "center",
                  }}
                >
                  <button
                    type="button"
                    onClick={() => setActiveModal(null)}
                    style={{
                      width: 195,
                      height: 38,
                      borderRadius: 5,
                      border: "1px solid #E5E7EB",
                      background: "#FFFFFF",
                      color: "#1F2937",
                      fontSize: 13.5,
                      fontWeight: 600,
                      cursor: "pointer",
                    }}
                  >
                    Close
                  </button>
                </div>
              </>
            )}

            {/* ── SUB-VIEW: EXCEL EXPORT TEMPLATE HISTORY LIST (EXACT SCREENSHOT) ── */}
            {exportDrawerMode === "templates_list" && (
              <>
                <div style={{ flex: 1, overflowY: "auto", padding: "26px 26px 20px" }}>
                  <div style={{ fontSize: 18, fontWeight: 700, color: "#374151" }}>
                    Excel Export
                  </div>
                  <div style={{ fontSize: 13, color: "#4B5563", marginTop: 6 }}>
                    Select from available template(s) or create your own
                  </div>

                  {/* Count + Create new template */}
                  <div
                    style={{
                      marginTop: 22,
                      marginBottom: 14,
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "center",
                    }}
                  >
                    <span style={{ fontSize: 13.5, color: "#4B5563", fontWeight: 500 }}>
                      {allExportTemplates.length} template(s) available
                    </span>

                    <button
                      type="button"
                      onClick={() => handleOpenCreateTemplate()}
                      style={{
                        border: "none",
                        background: "none",
                        padding: 0,
                        fontSize: 13.5,
                        fontWeight: 600,
                        color: "#374151",
                        cursor: "pointer",
                      }}
                    >
                      Create new template
                    </button>
                  </div>

                  {/* Saved Template History Cards */}
                  <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
                    {allExportTemplates.map((tpl) => {
                      const isSelected = tpl.id === activeExportTemplate.id;
                      const isDefault = tpl.id === defaultTemplateId;
                      const isDetailsOpen = expandedTemplateDetailsId === tpl.id;

                      return (
                        <div
                          key={tpl.id}
                          onClick={() => handleSelectExportTemplate(tpl.id)}
                          style={{
                            borderRadius: 8,
                            border: isSelected ? "1.25px solid #237868" : "1px solid #EAECEF",
                            background: isSelected ? "#EFF8F6" : "#FFFFFF",
                            padding: "18px 20px",
                            cursor: "pointer",
                            transition: "all 0.14s ease",
                          }}
                        >
                          {/* DEFAULT Bookmark Badge */}
                          {isDefault && (
                            <div
                              style={{
                                display: "inline-flex",
                                alignItems: "center",
                                gap: 6,
                                marginBottom: 8,
                              }}
                            >
                              <svg
                                width="12"
                                height="13"
                                viewBox="0 0 24 24"
                                fill="none"
                                stroke="#3B82F6"
                                strokeWidth="2.2"
                              >
                                <path
                                  d="M19 21l-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z"
                                  strokeLinecap="round"
                                  strokeLinejoin="round"
                                />
                              </svg>
                              <span
                                style={{
                                  fontSize: 11,
                                  fontWeight: 600,
                                  color: "#4B5563",
                                  letterSpacing: "0.05em",
                                }}
                              >
                                DEFAULT
                              </span>
                            </div>
                          )}

                          {/* Template Name + Selected Checkmark + Trash Delete */}
                          <div
                            style={{
                              display: "flex",
                              justifyContent: "space-between",
                              alignItems: "center",
                              gap: 10,
                            }}
                          >
                            <div
                              style={{
                                display: "flex",
                                alignItems: "center",
                                gap: 7,
                                fontSize: 14.5,
                                fontWeight: 700,
                                color: "#374151",
                              }}
                            >
                              <span>{tpl.name}</span>
                              {isSelected && (
                                <span
                                  style={{
                                    width: 18,
                                    height: 18,
                                    borderRadius: "50%",
                                    background: "#52585A",
                                    display: "inline-flex",
                                    alignItems: "center",
                                    justifyContent: "center",
                                    flexShrink: 0,
                                  }}
                                >
                                  <svg
                                    width="10"
                                    height="10"
                                    viewBox="0 0 24 24"
                                    fill="none"
                                    stroke="#FFFFFF"
                                    strokeWidth="3"
                                  >
                                    <polyline
                                      points="20 6 9 17 4 12"
                                      strokeLinecap="round"
                                      strokeLinejoin="round"
                                    />
                                  </svg>
                                </span>
                              )}
                            </div>

                            {!tpl.isBuiltIn && (
                              <button
                                type="button"
                                title="Delete template"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleDeleteCustomTemplate(tpl.id);
                                }}
                                style={{
                                  border: "none",
                                  background: "none",
                                  padding: 2,
                                  color: "#737B84",
                                  cursor: "pointer",
                                  display: "inline-flex",
                                  alignItems: "center",
                                }}
                              >
                                <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor">
                                  <path d="M9 3h6l1 2h4v2H4V5h4l1-2Zm1 6h2v9h-2V9Zm4 0h2v9h-2V9ZM6 9h12l-1 11a2 2 0 0 1-2 2H9a2 2 0 0 1-2-2L6 9Z" />
                                </svg>
                              </button>
                            )}
                          </div>

                          {/* Attribute count */}
                          <div style={{ fontSize: 13, color: "#4B5563", marginTop: 6 }}>
                            {tpl.attributes.length}{" "}
                            {tpl.attributes.length === 1 ? "attribute" : "attributes"}
                          </div>

                          {/* View Details & Set as default */}
                          <div
                            style={{
                              marginTop: 8,
                              display: "flex",
                              alignItems: "center",
                              gap: 16,
                            }}
                          >
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setExpandedTemplateDetailsId((curr) =>
                                  curr === tpl.id ? null : tpl.id
                                );
                              }}
                              style={{
                                border: "none",
                                background: "none",
                                padding: 0,
                                fontSize: 13,
                                fontWeight: 600,
                                color: "#374151",
                                cursor: "pointer",
                              }}
                            >
                              {isDetailsOpen ? "Hide Details" : "View Details"}
                            </button>

                            {isSelected && !isDefault && (
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleSetDefaultExportTemplate(tpl.id);
                                }}
                                style={{
                                  border: "none",
                                  background: "none",
                                  padding: 0,
                                  fontSize: 13,
                                  fontWeight: 600,
                                  color: "#374151",
                                  cursor: "pointer",
                                }}
                              >
                                Set as default
                              </button>
                            )}

                            {!tpl.isBuiltIn && (
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleOpenCreateTemplate(tpl);
                                }}
                                style={{
                                  border: "none",
                                  background: "none",
                                  padding: 0,
                                  fontSize: 13,
                                  fontWeight: 600,
                                  color: "#1E7E6C",
                                  cursor: "pointer",
                                  marginLeft: "auto",
                                }}
                              >
                                Edit
                              </button>
                            )}
                          </div>

                          {/* Expandable Attribute Preview Pills */}
                          {isDetailsOpen && (
                            <div
                              onClick={(e) => e.stopPropagation()}
                              style={{
                                marginTop: 12,
                                paddingTop: 10,
                                borderTop: "1px solid #DCE7E5",
                                display: "flex",
                                flexWrap: "wrap",
                                gap: 6,
                              }}
                            >
                              {tpl.attributes.map((attr, idx) => (
                                <span
                                  key={attr}
                                  style={{
                                    fontSize: 11.5,
                                    fontWeight: 500,
                                    color: "#374151",
                                    background: "#FFFFFF",
                                    border: "1px solid #D1D5DB",
                                    borderRadius: 4,
                                    padding: "3px 8px",
                                  }}
                                >
                                  {idx + 1}. {attr}
                                </span>
                              ))}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Bottom Fixed Footer: Back & Download */}
                <div
                  style={{
                    borderTop: "1px solid #EAECEF",
                    padding: "14px 24px",
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                    gap: 16,
                    background: "#FFFFFF",
                  }}
                >
                  <button
                    type="button"
                    onClick={() => setExportDrawerMode("main")}
                    style={{
                      width: 145,
                      height: 40,
                      borderRadius: 5,
                      border: "1px solid #E5E7EB",
                      background: "#FFFFFF",
                      color: "#1F2937",
                      fontSize: 13.5,
                      fontWeight: 600,
                      cursor: "pointer",
                    }}
                  >
                    Back
                  </button>

                  <button
                    type="button"
                    onClick={handleDownloadTemplateExcel}
                    style={{
                      width: 145,
                      height: 40,
                      borderRadius: 5,
                      border: "none",
                      background: "#0B1E2D",
                      color: "#FFFFFF",
                      fontSize: 13.5,
                      fontWeight: 600,
                      cursor: "pointer",
                    }}
                  >
                    Download
                  </button>
                </div>
              </>
            )}

            {/* ── SUB-VIEW: CREATE / EDIT TEMPLATE (EXACT SCREENSHOT 2 & 3 2-COLUMN SPLIT) ── */}
            {exportDrawerMode === "create_template" && (
              <div style={{ display: "flex", flex: 1, height: "100vh", overflow: "hidden" }}>
                {/* LEFT COLUMN: Select details */}
                <div
                  style={{
                    width: 390,
                    flexShrink: 0,
                    background: "#F8F9FA",
                    borderRight: "1px solid #EAECEF",
                    padding: "28px 28px 32px",
                    overflowY: "auto",
                  }}
                >
                  <div style={{ fontSize: 18, fontWeight: 700, color: "#4B5563" }}>
                    Select details
                  </div>
                  <div style={{ fontSize: 13, color: "#374151", marginTop: 6 }}>
                    Only selected details will be downloaded
                  </div>

                  {/* Select All */}
                  <div
                    style={{
                      marginTop: 22,
                      paddingBottom: 18,
                      borderBottom: "1px solid #EAECEF",
                    }}
                  >
                    <label
                      onClick={(e) => {
                        e.preventDefault();
                        handleToggleAllTemplateAttrs();
                      }}
                      style={{
                        display: "inline-flex",
                        alignItems: "center",
                        gap: 12,
                        cursor: "pointer",
                        userSelect: "none",
                      }}
                    >
                      <span
                        style={{
                          width: 20,
                          height: 20,
                          borderRadius: 3,
                          border:
                            templateSelectedAttrs.length === ALL_EXPORT_TEMPLATE_ATTRIBUTES.length
                              ? "1.5px solid #1E7E6C"
                              : "1px solid #D1D5DB",
                          background:
                            templateSelectedAttrs.length === ALL_EXPORT_TEMPLATE_ATTRIBUTES.length
                              ? "#1E7E6C"
                              : "#FFFFFF",
                          display: "inline-flex",
                          alignItems: "center",
                          justifyContent: "center",
                        }}
                      >
                        {templateSelectedAttrs.length === ALL_EXPORT_TEMPLATE_ATTRIBUTES.length && (
                          <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="#FFFFFF" strokeWidth="3">
                            <polyline points="20 6 9 17 4 12" strokeLinecap="round" strokeLinejoin="round" />
                          </svg>
                        )}
                      </span>
                      <span style={{ fontSize: 13.5, fontWeight: 500, color: "#374151" }}>
                        Select All
                      </span>
                    </label>
                  </div>

                  {/* Vertical Single-Column Details Checklist */}
                  <div
                    style={{
                      marginTop: 18,
                      display: "flex",
                      flexDirection: "column",
                      gap: 16,
                    }}
                  >
                    {ALL_EXPORT_TEMPLATE_ATTRIBUTES.map((attr) => {
                      const checked = templateSelectedAttrs.includes(attr);
                      return (
                        <label
                          key={attr}
                          onClick={(e) => {
                            e.preventDefault();
                            handleToggleTemplateAttr(attr);
                          }}
                          style={{
                            display: "flex",
                            alignItems: "center",
                            gap: 12,
                            cursor: "pointer",
                            userSelect: "none",
                          }}
                        >
                          <span
                            style={{
                              width: 20,
                              height: 20,
                              borderRadius: 3,
                              border: checked ? "1.5px solid #1E7E6C" : "1px solid #D1D5DB",
                              background: checked ? "#1E7E6C" : "#FFFFFF",
                              display: "inline-flex",
                              alignItems: "center",
                              justifyContent: "center",
                              flexShrink: 0,
                              transition: "all 0.12s ease",
                            }}
                          >
                            {checked && (
                              <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="#FFFFFF" strokeWidth="3">
                                <polyline points="20 6 9 17 4 12" strokeLinecap="round" strokeLinejoin="round" />
                              </svg>
                            )}
                          </span>
                          <span style={{ fontSize: 13.5, fontWeight: 500, color: "#374151" }}>
                            {attr}
                          </span>
                        </label>
                      );
                    })}
                  </div>
                </div>

                {/* RIGHT COLUMN: Create template */}
                <div
                  style={{
                    flex: 1,
                    display: "flex",
                    flexDirection: "column",
                    background: "#FFFFFF",
                    minWidth: 0,
                  }}
                >
                  <div style={{ flex: 1, overflowY: "auto", padding: "28px 28px 20px" }}>
                    <div style={{ fontSize: 18, fontWeight: 700, color: "#374151" }}>
                      {editingTemplateId ? "Edit template" : "Create template"}
                    </div>
                    <div style={{ fontSize: 13, color: "#4B5563", marginTop: 6 }}>
                      Enter template name and select details
                    </div>

                    <div style={{ marginTop: 22 }}>
                      <label
                        style={{
                          display: "block",
                          fontSize: 13,
                          fontWeight: 500,
                          color: "#4B5563",
                          marginBottom: 8,
                        }}
                      >
                        *Enter template name
                      </label>
                      <input
                        type="text"
                        placeholder="Enter name"
                        value={templateNameInput}
                        onChange={(e) => setTemplateNameInput(e.target.value)}
                        style={{
                          width: "100%",
                          height: 42,
                          padding: "0 12px",
                          borderRadius: 4,
                          border: "1px solid #E5E7EB",
                          fontSize: 14,
                          color: "#111827",
                          outline: "none",
                          boxSizing: "border-box",
                        }}
                      />
                    </div>

                    {templateSelectedAttrs.length === 0 ? (
                      /* Empty State Illustration matching Screenshot 2 */
                      <div
                        style={{
                          marginTop: 24,
                          background: "#F5F6F7",
                          borderRadius: 8,
                          padding: "42px 24px 38px",
                          textAlign: "center",
                        }}
                      >
                        <svg width="240" height="165" viewBox="0 0 240 165" fill="none" style={{ margin: "0 auto" }}>
                          {/* Row 1 */}
                          <rect x="26" y="18" width="188" height="36" rx="6" fill="#EAECEF" />
                          <rect x="44" y="6" width="34" height="34" rx="5" fill="#F8F9FA" stroke="#D1D5DB" strokeWidth="3.5" />
                          <rect x="112" y="30" width="88" height="13" rx="6.5" fill="#CFD4DA" />
                          {/* Teal Hand Cursor */}
                          <path
                            d="M62 34v18.5l-4.2-3.5a2.8 2.8 0 0 0-3.8 4.1l9.2 9.9c1.5 1.6 3.6 2.5 5.8 2.5h5.5c4.1 0 7.5-3.4 7.5-7.5v-10a3 3 0 0 0-4.5-2.6 3 3 0 0 0-4.5-1.8 3 3 0 0 0-4.5-1.6V34a3.25 3.25 0 0 0-6.5 0Z"
                            fill="#177A68"
                          />

                          {/* Row 2 */}
                          <rect x="26" y="68" width="188" height="36" rx="6" fill="#EAECEF" />
                          <rect x="52" y="76" width="20" height="20" rx="4" stroke="#CFD4DA" strokeWidth="2.5" />
                          <rect x="112" y="80" width="88" height="13" rx="6.5" fill="#CFD4DA" />

                          {/* Row 3 */}
                          <rect x="26" y="118" width="188" height="36" rx="6" fill="#EAECEF" />
                          <rect x="52" y="126" width="20" height="20" rx="4" stroke="#CFD4DA" strokeWidth="2.5" />
                          <rect x="112" y="130" width="88" height="13" rx="6.5" fill="#CFD4DA" />
                        </svg>

                        <div style={{ fontSize: 15, fontWeight: 700, color: "#4B5563", marginTop: 18 }}>
                          No details selected
                        </div>
                        <div style={{ fontSize: 12.5, color: "#6B7280", marginTop: 6, lineHeight: 1.5 }}>
                          Select details on the left to arrange them in order here
                        </div>
                      </div>
                    ) : (
                      /* Selected Reorderable Attributes List matching Screenshot 3 */
                      <div style={{ marginTop: 22 }}>
                        <div style={{ fontSize: 13, fontWeight: 500, color: "#4B5563", marginBottom: 14 }}>
                          {templateSelectedAttrs.length}{" "}
                          {templateSelectedAttrs.length === 1 ? "attribute" : "attributes"} selected
                        </div>

                        <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                          {templateSelectedAttrs.map((attr, idx) => (
                            <div
                              key={attr}
                              draggable
                              onDragStart={() => setDraggedAttrIdx(idx)}
                              onDragOver={(e) => e.preventDefault()}
                              onDrop={() => {
                                if (draggedAttrIdx === null || draggedAttrIdx === idx) return;
                                setTemplateSelectedAttrs((prev) => {
                                  const copy = [...prev];
                                  const [moved] = copy.splice(draggedAttrIdx, 1);
                                  copy.splice(idx, 0, moved);
                                  return copy;
                                });
                                setDraggedAttrIdx(null);
                              }}
                              onDragEnd={() => setDraggedAttrIdx(null)}
                              style={{
                                display: "flex",
                                alignItems: "center",
                                justifyContent: "space-between",
                                gap: 12,
                                padding: "6px 4px",
                                borderRadius: 6,
                                background: draggedAttrIdx === idx ? "#EFF8F6" : "#FFFFFF",
                                cursor: "grab",
                              }}
                            >
                              <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
                                {/* 6-dot drag handle */}
                                <svg width="14" height="16" viewBox="0 0 14 16" fill="#374151">
                                  <circle cx="4" cy="3" r="1.4" />
                                  <circle cx="10" cy="3" r="1.4" />
                                  <circle cx="4" cy="8" r="1.4" />
                                  <circle cx="10" cy="8" r="1.4" />
                                  <circle cx="4" cy="13" r="1.4" />
                                  <circle cx="10" cy="13" r="1.4" />
                                </svg>
                                <span style={{ fontSize: 14, color: "#374151", fontWeight: 500 }}>
                                  {attr}
                                </span>
                              </div>

                              {/* Right Trash Button */}
                              <button
                                type="button"
                                title="Remove attribute"
                                onClick={() => handleToggleTemplateAttr(attr)}
                                style={{
                                  width: 38,
                                  height: 32,
                                  borderRadius: 5,
                                  border: "1px solid #EAECEF",
                                  background: "#FFFFFF",
                                  color: "#9CA3AF",
                                  display: "inline-flex",
                                  alignItems: "center",
                                  justifyContent: "center",
                                  cursor: "pointer",
                                }}
                              >
                                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                                  <path d="M3 6h18M8 6V4h8v2m-9 0 1 14h8l1-14" strokeLinecap="round" strokeLinejoin="round" />
                                </svg>
                              </button>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Bottom Sticky Footer: Back & Create */}
                  <div
                    style={{
                      borderTop: "1px solid #EAECEF",
                      padding: "14px 28px",
                      display: "flex",
                      justifyContent: "space-between",
                      gap: 16,
                      background: "#FFFFFF",
                    }}
                  >
                    <button
                      type="button"
                      onClick={() => setExportDrawerMode("templates_list")}
                      style={{
                        flex: 1,
                        height: 42,
                        borderRadius: 5,
                        border: "1px solid #E5E7EB",
                        background: "#FFFFFF",
                        color: "#1F2937",
                        fontSize: 14,
                        fontWeight: 600,
                        cursor: "pointer",
                      }}
                    >
                      Back
                    </button>

                    <button
                      type="button"
                      onClick={handleSaveCustomTemplate}
                      style={{
                        flex: 1,
                        height: 42,
                        borderRadius: 5,
                        border: "none",
                        background: "#0B1E2D",
                        color: "#FFFFFF",
                        fontSize: 14,
                        fontWeight: 600,
                        cursor: "pointer",
                      }}
                    >
                      {editingTemplateId ? "Save" : "Create"}
                    </button>
                  </div>
                </div>
              </div>
            )}

            {/* ── SUB-VIEW: UPDATE IMAGES FOR N PRODUCT(S) ── */}
            {exportDrawerMode === "update_images" && (
              <>
                <div style={{ flex: 1, overflowY: "auto", padding: "24px 26px" }}>
                  <div style={{ fontSize: 18, fontWeight: 700, color: "#111827" }}>
                    Update Images ({exportTargetProducts.length} product
                    {exportTargetProducts.length === 1 ? "" : "s"})
                  </div>
                  <div style={{ fontSize: 13, color: "#6B7280", marginTop: 6, lineHeight: 1.5 }}>
                    Upload multiple photos named by Product ID (e.g. <code>12694.jpg</code>,{" "}
                    <code>12694_2.png</code>) to update in bulk, or upload directly next to any product below.
                  </div>

                  {/* Dropzone / Multi-photo button */}
                  <div
                    onClick={() => bulkImagesUpdateInputRef.current?.click()}
                    style={{
                      marginTop: 18,
                      padding: "22px 18px",
                      borderRadius: 8,
                      border: "1.5px dashed #237868",
                      background: "#F2FAF8",
                      textAlign: "center",
                      cursor: isUpdatingBulkImages ? "wait" : "pointer",
                    }}
                  >
                    <div style={{ fontSize: 14, fontWeight: 700, color: "#1E6F5F" }}>
                      {isUpdatingBulkImages ? "Uploading & Matching Images..." : "+ Select Multiple Images"}
                    </div>
                    <div style={{ fontSize: 12, color: "#4B5563", marginTop: 4 }}>
                      Auto-matches filenames to Product IDs and updates photos in database
                    </div>
                  </div>

                  {/* Per-product direct photo replace list */}
                  <div style={{ marginTop: 20, display: "flex", flexDirection: "column", gap: 10 }}>
                    {exportTargetProducts.slice(0, 40).map((prod) => {
                      const thumb = extractProductGalleryUrls(prod)[0] || FALLBACK_IMG;
                      return (
                        <div
                          key={prod.id}
                          style={{
                            display: "flex",
                            alignItems: "center",
                            justifyContent: "space-between",
                            gap: 12,
                            padding: "8px 12px",
                            border: "1px solid #EAECEF",
                            borderRadius: 8,
                          }}
                        >
                          <div style={{ display: "flex", alignItems: "center", gap: 10, minWidth: 0 }}>
                            <img
                              src={thumb}
                              alt={String(prod.sku || prod.id)}
                              style={{
                                width: 42,
                                height: 42,
                                objectFit: "contain",
                                border: "1px solid #F3F4F6",
                                borderRadius: 4,
                              }}
                            />
                            <div style={{ minWidth: 0 }}>
                              <div style={{ fontSize: 13.5, fontWeight: 700, color: "#111827" }}>
                                ID : {prod.sku || prod.id}
                              </div>
                              <div
                                style={{
                                  fontSize: 12,
                                  color: "#6B7280",
                                  whiteSpace: "nowrap",
                                  overflow: "hidden",
                                  textOverflow: "ellipsis",
                                  maxWidth: 185,
                                }}
                              >
                                {prod.name}
                              </div>
                            </div>
                          </div>

                          <label
                            style={{
                              height: 32,
                              padding: "0 12px",
                              borderRadius: 5,
                              border: "1px solid #82B9AE",
                              background: "#F2FAF8",
                              color: "#1E6F5F",
                              fontSize: 12.5,
                              fontWeight: 600,
                              display: "inline-flex",
                              alignItems: "center",
                              cursor: "pointer",
                              flexShrink: 0,
                            }}
                          >
                            Upload Photo
                            <input
                              type="file"
                              accept="image/*"
                              style={{ display: "none" }}
                              onChange={(e) => {
                                handleSingleTargetProductImageReplace(prod.id, e.target.files?.[0]);
                                e.target.value = "";
                              }}
                            />
                          </label>
                        </div>
                      );
                    })}
                  </div>
                </div>

                <div
                  style={{
                    borderTop: "1px solid #EAECEF",
                    padding: "14px 24px",
                    display: "flex",
                    justifyContent: "space-between",
                    gap: 12,
                  }}
                >
                  <button
                    type="button"
                    onClick={() => setExportDrawerMode("main")}
                    style={{
                      flex: 1,
                      height: 38,
                      borderRadius: 5,
                      border: "1px solid #E5E7EB",
                      background: "#FFFFFF",
                      color: "#1F2937",
                      fontWeight: 600,
                      cursor: "pointer",
                    }}
                  >
                    Back
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveModal(null)}
                    style={{
                      flex: 1,
                      height: 38,
                      borderRadius: 5,
                      border: "none",
                      background: "#237868",
                      color: "#FFFFFF",
                      fontWeight: 600,
                      cursor: "pointer",
                    }}
                  >
                    Done
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {/* ========================================================================
          MODAL 7: LABEL DOWNLOAD SUCCESS POPUP (EXACT IMAGE 1 CONFIRMATION)
          ======================================================================== */}
      {labelDownloadSuccessCount !== null && (
        <div
          style={modalBackdropStyle}
          onClick={() => setLabelDownloadSuccessCount(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{
              width: "100%",
              maxWidth: 495,
              background: "#FFFFFF",
              borderRadius: 6,
              padding: "42px 36px 46px",
              position: "relative",
              boxShadow: "0 20px 50px rgba(15, 23, 42, 0.2)",
              textAlign: "center",
            }}
          >
            <button
              type="button"
              onClick={() => setLabelDownloadSuccessCount(null)}
              style={{
                position: "absolute",
                top: 14,
                right: 16,
                border: "none",
                background: "none",
                color: "#9CA3AF",
                fontSize: 21,
                lineHeight: 1,
                cursor: "pointer",
              }}
            >
              ×
            </button>

            {/* Green QR + Teal Checkmark Icon matching Image 1 */}
            <div style={{ display: "inline-flex", justifyContent: "center", marginBottom: 18 }}>
              <svg width="88" height="84" viewBox="0 0 88 84" fill="none">
                {/* Top-Left Green Finder Square */}
                <rect x="8" y="6" width="26" height="26" rx="5" fill="#64B943" />
                <circle cx="21" cy="19" r="3.2" fill="#FFFFFF" />

                {/* Top-Right Green Finder Square */}
                <rect x="42" y="6" width="26" height="26" rx="5" fill="#64B943" />
                <circle cx="55" cy="19" r="3.2" fill="#FFFFFF" />

                {/* Bottom-Left Green Finder Square */}
                <rect x="8" y="40" width="26" height="26" rx="5" fill="#64B943" />
                <circle cx="21" cy="53" r="3.2" fill="#FFFFFF" />

                {/* Bottom-Right Green QR Trace Nodes */}
                <path
                  d="M44 42 L53 50 L62 43 M53 50 L44 58"
                  stroke="#64B943"
                  strokeWidth="4.5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
                <circle cx="44" cy="42" r="3" fill="#64B943" />
                <circle cx="62" cy="43" r="3" fill="#64B943" />
                <circle cx="44" cy="58" r="3" fill="#64B943" />

                {/* Overlapping Dark-Teal Checkmark Badge */}
                <circle cx="64" cy="63" r="16" fill="#177A68" stroke="#FFFFFF" strokeWidth="3.5" />
                <polyline
                  points="57 63.5 62 68.5 71.5 58.5"
                  stroke="#FFFFFF"
                  strokeWidth="3.2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
            </div>

            <div
              style={{
                fontSize: 17,
                fontWeight: 700,
                color: "#111827",
                lineHeight: 1.45,
                maxWidth: 380,
                margin: "0 auto",
              }}
            >
              {labelDownloadSuccessCount} labels downloaded successfully of{" "}
              {labelDownloadSuccessCount}
              <br />
              products and their variants
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================
          MODAL 8: PRODUCT QUICK-VIEW DETAILS POPUP CARD (ON PRODUCT CLICK)
          ======================================================================== */}
      {quickViewProduct && (
        <div
          style={{
            position: "fixed",
            inset: 0,
            background: "rgba(15, 23, 42, 0.42)",
            zIndex: 1080,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            padding: "20px 24px",
          }}
          onClick={() => setQuickViewProductId(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{
              width: "100%",
              maxWidth: 1020,
              maxHeight: "88vh",
              background: "#FFFFFF",
              borderRadius: 6,
              boxShadow: "0 24px 60px rgba(15, 23, 42, 0.24)",
              position: "relative",
              overflowY: "auto",
              padding: "32px 38px 28px",
            }}
          >
            {/* Top-Right Close Button */}
            <button
              type="button"
              onClick={() => setQuickViewProductId(null)}
              title="Close"
              style={{
                position: "absolute",
                top: 16,
                right: 20,
                border: "none",
                background: "none",
                color: "#6B7280",
                fontSize: 22,
                lineHeight: 1,
                cursor: "pointer",
                padding: 4,
              }}
            >
              ×
            </button>

            <div
              style={{
                display: "grid",
                gridTemplateColumns: "minmax(0, 1.25fr) minmax(0, 1fr)",
                gap: 40,
                alignItems: "start",
              }}
            >
              {/* ── LEFT: IMAGE GALLERY + SHARE LINK + IMAGE DOWNLOAD ── */}
              <div>
                {/* Counter: "1 of 6" */}
                <div
                  style={{
                    textAlign: "right",
                    fontSize: 12,
                    fontWeight: 500,
                    color: "#4B5563",
                    marginBottom: 8,
                  }}
                >
                  {Math.min(quickViewImgIdx + 1, quickViewImages.length)} of {quickViewImages.length}
                </div>

                {/* Main Image Canvas */}
                <div
                  style={{
                    height: 360,
                    background: "#FFFFFF",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    position: "relative",
                    padding: "8px 20px",
                  }}
                >
                  <img
                    src={quickViewImages[quickViewImgIdx] || quickViewImages[0] || FALLBACK_IMG}
                    alt={quickViewProduct.name || String(quickViewProduct.sku || quickViewProduct.id)}
                    style={{
                      maxWidth: "100%",
                      maxHeight: "100%",
                      objectFit: "contain",
                    }}
                    onError={(e) => {
                      (e.target as HTMLImageElement).src = FALLBACK_IMG;
                    }}
                  />

                  {/* Bottom-Right Share & Download Image Controls */}
                  <div
                    style={{
                      position: "absolute",
                      right: 6,
                      bottom: 8,
                      display: "flex",
                      alignItems: "center",
                      gap: 8,
                    }}
                  >
                    {quickViewShareCopied && (
                      <span
                        style={{
                          background: "#111827",
                          color: "#FFFFFF",
                          fontSize: 11.5,
                          fontWeight: 600,
                          padding: "4px 9px",
                          borderRadius: 9999,
                        }}
                      >
                        Link copied!
                      </span>
                    )}

                    {/* Download Current Image Button */}
                    <button
                      type="button"
                      onClick={handleQuickViewDownloadCurrentImage}
                      disabled={isDownloadingProductImg}
                      title="Download this image"
                      style={{
                        height: 32,
                        padding: "0 10px",
                        borderRadius: 9999,
                        border: "1px solid #E5E7EB",
                        background: "#FFFFFF",
                        color: "#374151",
                        fontSize: 12,
                        fontWeight: 600,
                        display: "inline-flex",
                        alignItems: "center",
                        gap: 5,
                        cursor: isDownloadingProductImg ? "wait" : "pointer",
                        boxShadow: "0 2px 6px rgba(15,23,42,0.06)",
                      }}
                    >
                      <svg
                        width="14"
                        height="14"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2"
                      >
                        <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" strokeLinecap="round" />
                        <polyline points="7 10 12 15 17 10" strokeLinecap="round" strokeLinejoin="round" />
                        <line x1="12" y1="15" x2="12" y2="3" strokeLinecap="round" />
                      </svg>
                      <span>Download</span>
                    </button>

                    {/* Download All Images Button (when multiple images exist) */}
                    {quickViewImages.length > 1 && (
                      <button
                        type="button"
                        onClick={handleQuickViewDownloadAllImages}
                        disabled={isDownloadingProductImg}
                        title={`Download all ${quickViewImages.length} images`}
                        style={{
                          height: 32,
                          padding: "0 10px",
                          borderRadius: 9999,
                          border: "1px solid #237868",
                          background: "#EFF8F6",
                          color: "#1E5B4F",
                          fontSize: 12,
                          fontWeight: 600,
                          display: "inline-flex",
                          alignItems: "center",
                          gap: 4,
                          cursor: isDownloadingProductImg ? "wait" : "pointer",
                        }}
                      >
                        <span>All ({quickViewImages.length})</span>
                      </button>
                    )}

                    {/* Share Product Link Icon Button (Exact Chain-Link Icon from Screenshot) */}
                    <button
                      type="button"
                      onClick={handleQuickViewShare}
                      title="Copy / Share product link"
                      style={{
                        width: 32,
                        height: 32,
                        borderRadius: "50%",
                        border: "1px solid #E5E7EB",
                        background: "#FFFFFF",
                        color: "#4B5563",
                        display: "inline-flex",
                        alignItems: "center",
                        justifyContent: "center",
                        cursor: "pointer",
                        boxShadow: "0 2px 6px rgba(15,23,42,0.06)",
                      }}
                    >
                      <svg
                        width="15"
                        height="15"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      >
                        <path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71" />
                        <path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71" />
                      </svg>
                    </button>
                  </div>
                </div>

                {/* Carousel Dots */}
                <div
                  style={{
                    display: "flex",
                    justifyContent: "center",
                    alignItems: "center",
                    gap: 10,
                    margin: "12px 0 18px",
                  }}
                >
                  {quickViewImages.map((_, idx) => {
                    const active = idx === quickViewImgIdx;
                    return (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => setQuickViewImgIdx(idx)}
                        style={{
                          width: active ? 8 : 7,
                          height: active ? 8 : 7,
                          borderRadius: "50%",
                          padding: 0,
                          border: active ? "1.5px solid #6B7280" : "none",
                          background: active ? "#FFFFFF" : "#D1D5DB",
                          cursor: "pointer",
                        }}
                      />
                    );
                  })}
                </div>

                {/* Bottom Thumbnails Strip */}
                <div
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: 14,
                    overflowX: "auto",
                    paddingBottom: 4,
                  }}
                >
                  {quickViewImages.map((imgUrl, idx) => {
                    const active = idx === quickViewImgIdx;
                    return (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => setQuickViewImgIdx(idx)}
                        style={{
                          width: 76,
                          height: 50,
                          flexShrink: 0,
                          padding: 4,
                          background: "#FFFFFF",
                          border: active ? "1.5px solid #1F2937" : "1px solid transparent",
                          cursor: "pointer",
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "center",
                        }}
                      >
                        <img
                          src={imgUrl}
                          alt={`Thumbnail ${idx + 1}`}
                          style={{
                            maxWidth: "100%",
                            maxHeight: "100%",
                            objectFit: "contain",
                          }}
                          onError={(e) => {
                            (e.target as HTMLImageElement).src = FALLBACK_IMG;
                          }}
                        />
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* ── RIGHT: ID, ADDED DATE, < > DELETE EDIT DETAILS, SPECS LIST ── */}
              <div style={{ paddingTop: 4 }}>
                <div
                  style={{
                    fontSize: 22,
                    fontWeight: 700,
                    color: "#4B5563",
                    letterSpacing: "-0.01em",
                  }}
                >
                  ID: {quickViewProduct.sku || quickViewProduct.id}
                </div>

                <div style={{ fontSize: 12, color: "#9CA3AF", marginTop: 6 }}>
                  Added on {formatProductDate(quickViewProduct.createdAt)}
                </div>

                {/* Controls Bar: < | > | Delete | Edit Details */}
                <div
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: 8,
                    flexWrap: "wrap",
                    marginTop: 18,
                    marginBottom: 24,
                  }}
                >
                  <button
                    type="button"
                    disabled={quickViewIndex <= 0}
                    onClick={handleQuickViewPrevProduct}
                    title="Previous product"
                    style={{
                      width: 36,
                      height: 38,
                      borderRadius: 5,
                      border: "1px solid #E5E7EB",
                      background: "#FFFFFF",
                      color: quickViewIndex > 0 ? "#1F2937" : "#D1D5DB",
                      display: "inline-flex",
                      alignItems: "center",
                      justifyContent: "center",
                      cursor: quickViewIndex > 0 ? "pointer" : "not-allowed",
                    }}
                  >
                    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                      <polyline points="15 18 9 12 15 6" strokeLinecap="round" strokeLinejoin="round" />
                    </svg>
                  </button>

                  <button
                    type="button"
                    disabled={quickViewIndex < 0 || quickViewIndex >= displayedProducts.length - 1}
                    onClick={handleQuickViewNextProduct}
                    title="Next product"
                    style={{
                      width: 36,
                      height: 38,
                      borderRadius: 5,
                      border: "1px solid #E5E7EB",
                      background: "#FFFFFF",
                      color:
                        quickViewIndex >= 0 && quickViewIndex < displayedProducts.length - 1
                          ? "#1F2937"
                          : "#D1D5DB",
                      display: "inline-flex",
                      alignItems: "center",
                      justifyContent: "center",
                      cursor:
                        quickViewIndex >= 0 && quickViewIndex < displayedProducts.length - 1
                          ? "pointer"
                          : "not-allowed",
                    }}
                  >
                    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                      <polyline points="9 18 15 12 9 6" strokeLinecap="round" strokeLinejoin="round" />
                    </svg>
                  </button>

                  <button
                    type="button"
                    onClick={() => setQuickViewDeleteConfirm((v) => !v)}
                    style={{
                      height: 38,
                      padding: "0 30px",
                      borderRadius: 5,
                      border: "1px solid #F3A6B1",
                      background: "#FFFFFF",
                      color: "#E1495B",
                      fontSize: 13.5,
                      fontWeight: 600,
                      cursor: "pointer",
                    }}
                  >
                    Delete
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      const targetId = quickViewProduct.id;
                      setQuickViewProductId(null);
                      navigate(`/admin/sourcewiz/product-details/edit/${encodeURIComponent(targetId)}/basic`);
                    }}
                    style={{
                      height: 38,
                      padding: "0 22px",
                      borderRadius: 5,
                      border: "none",
                      background: "#323A3B",
                      color: "#FFFFFF",
                      fontSize: 13.5,
                      fontWeight: 600,
                      cursor: "pointer",
                    }}
                  >
                    Edit Details
                  </button>
                </div>

                {/* Inline Delete Confirmation Banner */}
                {quickViewDeleteConfirm && (
                  <div
                    style={{
                      marginBottom: 18,
                      padding: "11px 14px",
                      borderRadius: 6,
                      background: "#FEF2F2",
                      border: "1px solid #FECACA",
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "space-between",
                      gap: 10,
                    }}
                  >
                    <span style={{ fontSize: 12.5, fontWeight: 600, color: "#991B1B" }}>
                      Delete ID: {quickViewProduct.sku || quickViewProduct.id}?
                    </span>
                    <div style={{ display: "flex", gap: 8 }}>
                      <button
                        type="button"
                        onClick={() => setQuickViewDeleteConfirm(false)}
                        style={{
                          padding: "5px 10px",
                          borderRadius: 4,
                          border: "1px solid #D1D5DB",
                          background: "#FFFFFF",
                          fontSize: 12,
                          fontWeight: 600,
                          cursor: "pointer",
                        }}
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        onClick={handleQuickViewConfirmDelete}
                        style={{
                          padding: "5px 12px",
                          borderRadius: 4,
                          border: "none",
                          background: "#DC2626",
                          color: "#FFFFFF",
                          fontSize: 12,
                          fontWeight: 600,
                          cursor: "pointer",
                        }}
                      >
                        Confirm Delete
                      </button>
                    </div>
                  </div>
                )}

                {/* Scrollable Key-Value Details List */}
                <div
                  style={{
                    maxHeight: 330,
                    overflowY: "auto",
                    paddingRight: 8,
                    display: "flex",
                    flexDirection: "column",
                    gap: 16,
                  }}
                >
                  {(() => {
                    const fd = quickViewProduct.fullDetails || {};
                    const dims = parseDimensions(quickViewProduct);
                    const computedSize =
                      quickViewProduct.sizeCm ||
                      quickViewProduct.dimensions ||
                      fd.sizeCm ||
                      (dims.l && dims.w && dims.h ? `${dims.l}X${dims.w}X${dims.h}` : "");

                    const rows: Array<{ label: string; value: any }> = [
                      { label: "Category", value: quickViewProduct.category || fd.category },
                      { label: "Sub Category", value: quickViewProduct.subCategory || fd.subCategory },
                      {
                        label: "Collection Name",
                        value: quickViewProduct.collectionName || fd.collectionName,
                      },
                      { label: "Material", value: quickViewProduct.material || fd.material },
                      { label: "Size (CM)", value: computedSize },
                      { label: "Product Name", value: quickViewProduct.name || fd.productName },
                      { label: "Assembled/KD", value: quickViewProduct.assembledKd || fd.assembledKd },
                      { label: "Color", value: quickViewProduct.color || fd.color },
                      { label: "Wood Finish", value: quickViewProduct.woodFinish || fd.woodFinish },
                      { label: "Metal Finish", value: quickViewProduct.metalFinish || fd.metalFinish },
                      {
                        label: "CBM",
                        value:
                          quickViewProduct.cbm != null && Number(quickViewProduct.cbm) > 0
                            ? Number(quickViewProduct.cbm).toFixed(3)
                            : fd.cbm,
                      },
                      {
                        label: "Selling Price",
                        value:
                          quickViewProduct.fobPriceUsd != null && Number(quickViewProduct.fobPriceUsd) > 0
                            ? `$${Number(quickViewProduct.fobPriceUsd).toFixed(2)}`
                            : fd.sellingPriceVal
                            ? `$${fd.sellingPriceVal}`
                            : "",
                      },
                      {
                        label: "MOQ",
                        value:
                          quickViewProduct.moq != null && Number(quickViewProduct.moq) > 0
                            ? `${quickViewProduct.moq} Pcs`
                            : fd.moq,
                      },
                      { label: "Buyer Code", value: quickViewProduct.buyerCode || fd.buyerCode },
                      {
                        label: "Production Technique",
                        value: quickViewProduct.productionTechnique || fd.productionTechnique,
                      },
                      {
                        label: "20'ft",
                        value: quickViewProduct.container20ft || fd.ft20 || fd.container20ft,
                      },
                      {
                        label: "Loadability (40'ft HC)",
                        value:
                          quickViewProduct.loadability40hc || fd.loadability40ftHc || fd.loadability40hc,
                      },
                      {
                        label: "40'ft GP",
                        value:
                          quickViewProduct.gp40ft && Number(quickViewProduct.gp40ft) > 0
                            ? String(quickViewProduct.gp40ft)
                            : fd.gp40ft,
                      },
                      { label: "Theme", value: quickViewProduct.theme || fd.theme },
                      { label: "Season", value: quickViewProduct.season || fd.season },
                      {
                        label: "Product Cost",
                        value: quickViewProduct.productCost || fd.internalCostPriceVal,
                      },
                      {
                        label: "Search keywords",
                        value: quickViewProduct.searchKeywords || fd.searchKeywords,
                      },
                      { label: "Vendor Name", value: quickViewProduct.vendorName || fd.vendorName },
                      {
                        label: "Price from Vendor",
                        value: quickViewProduct.priceFromVendor || fd.priceFromVendorVal,
                      },
                      { label: "Exclusive For", value: quickViewProduct.exclusiveFor || fd.exclusiveFor },
                      { label: "Sampling Time", value: quickViewProduct.samplingTime || fd.samplingTime },
                      {
                        label: "Production Time",
                        value:
                          quickViewProduct.productionTime || fd.productionTime || fd.leadTimeDays,
                      },
                      { label: "Remarks", value: quickViewProduct.remarks || fd.remarks },
                      {
                        label: "Buyer session notes",
                        value: quickViewProduct.buyerSessionNotes || fd.buyerSessionNotes,
                      },
                      { label: "Description", value: quickViewProduct.description || fd.description },
                    ].filter(
                      (r) => r.value !== undefined && r.value !== null && String(r.value).trim() !== ""
                    );

                    return rows.map((row) => (
                      <div
                        key={row.label}
                        style={{
                          display: "grid",
                          gridTemplateColumns: "132px 1fr",
                          columnGap: 18,
                          alignItems: "baseline",
                        }}
                      >
                        <span
                          style={{
                            fontSize: 13.5,
                            fontWeight: 500,
                            color: "#6B7280",
                            lineHeight: 1.4,
                          }}
                        >
                          {row.label}
                        </span>
                        <span
                          style={{
                            fontSize: 14.5,
                            fontWeight: 500,
                            color: "#1F2937",
                            lineHeight: 1.45,
                            wordBreak: "break-word",
                          }}
                        >
                          {String(row.value)}
                        </span>
                      </div>
                    ));
                  })()}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

/* ── Shared Inline Styles ── */
const filterPopoverStyle: React.CSSProperties = {
  position: "absolute",
  top: "calc(100% + 6px)",
  left: 0,
  minWidth: 175,
  maxHeight: 280,
  overflowY: "auto",
  background: "#FFFFFF",
  border: "1px solid #E5E7EB",
  borderRadius: 8,
  boxShadow: "0 10px 24px rgba(15, 23, 42, 0.12)",
  zIndex: 65,
  padding: "4px 0",
};

const filterOptionStyle = (active: boolean): React.CSSProperties => ({
  width: "100%",
  padding: "8px 14px",
  border: "none",
  background: active ? "#EAF4F1" : "transparent",
  color: active ? "#1E5B4F" : "#374151",
  fontWeight: active ? 600 : 400,
  fontSize: 13,
  textAlign: "left",
  cursor: "pointer",
});

const modalBackdropStyle: React.CSSProperties = {
  position: "fixed",
  inset: 0,
  background: "rgba(15, 23, 42, 0.45)",
  zIndex: 1000,
  display: "flex",
  alignItems: "center",
  justifyContent: "center",
  padding: 18,
};

const modalBoxStyle: React.CSSProperties = {
  width: "100%",
  background: "#FFFFFF",
  borderRadius: 12,
  boxShadow: "0 20px 50px rgba(15, 23, 42, 0.22)",
  overflow: "hidden",
};

const modalHeaderStyle: React.CSSProperties = {
  padding: "16px 22px",
  borderBottom: "1px solid #E5E7EB",
  display: "flex",
  alignItems: "center",
  justifyContent: "space-between",
  gap: 12,
};

const modalFooterStyle: React.CSSProperties = {
  padding: "14px 22px",
  borderTop: "1px solid #E5E7EB",
  background: "#F9FAFB",
  display: "flex",
  justifyContent: "flex-end",
  gap: 10,
};

const closeBtnStyle: React.CSSProperties = {
  background: "none",
  border: "none",
  fontSize: 22,
  lineHeight: 1,
  color: "#6B7280",
  cursor: "pointer",
};

const fieldLabelStyle: React.CSSProperties = {
  display: "block",
  fontSize: 12.5,
  fontWeight: 600,
  color: "#374151",
  marginBottom: 6,
};

const inputStyle: React.CSSProperties = {
  width: "100%",
  height: 38,
  padding: "0 12px",
  borderRadius: 6,
  border: "1px solid #D1D5DB",
  fontSize: 13.5,
  color: "#111827",
  background: "#FFFFFF",
  boxSizing: "border-box",
};

const segBtnStyle = (active: boolean): React.CSSProperties => ({
  flex: 1,
  height: 36,
  padding: "0 12px",
  borderRadius: 6,
  border: active ? "1.5px solid #237868" : "1px solid #D1D5DB",
  background: active ? "#EAF4F1" : "#FFFFFF",
  color: active ? "#1E5B4F" : "#4B5563",
  fontSize: 12.5,
  fontWeight: 600,
  cursor: "pointer",
});

const primaryBtnStyle: React.CSSProperties = {
  height: 38,
  padding: "0 18px",
  borderRadius: 6,
  border: "none",
  background: "#237868",
  color: "#FFFFFF",
  fontSize: 13.5,
  fontWeight: 600,
  cursor: "pointer",
};

const secondaryBtnStyle: React.CSSProperties = {
  height: 38,
  padding: "0 16px",
  borderRadius: 6,
  border: "1px solid #D1D5DB",
  background: "#FFFFFF",
  color: "#374151",
  fontSize: 13.5,
  fontWeight: 600,
  cursor: "pointer",
};

const tableCellStyle: React.CSSProperties = {
  padding: "6px 5px",
  verticalAlign: "middle",
};

const cellInputStyle: React.CSSProperties = {
  height: 32,
  padding: "0 8px",
  borderRadius: 5,
  border: "1px solid #D1D5DB",
  fontSize: 12.5,
  color: "#111827",
  background: "#FFFFFF",
  boxSizing: "border-box",
};
