import pptxgen from "pptxgenjs";

export interface CatalogProductItem {
  id: string;
  sku: string;
  buyerCode?: string;
  name: string;
  description?: string;
  category: string;
  subCategory?: string;
  collectionName?: string;
  color?: string;
  productionTechnique?: string;
  material?: string;
  woodFinish?: string;
  metalFinish?: string;
  finishImage?: string;
  sizeCm?: string;
  dimensions?: string;
  lengthCm?: number | null;
  widthCm?: number | null;
  heightCm?: number | null;
  fobPriceUsd: number;
  moq: number;
  cbm: number;
  gp40ft?: number;
  netWeight?: string;
  grossWeight?: string;
  loadability40hc?: string;
  container20ft?: string;
  assembledKd?: string;
  theme?: string;
  season?: string;
  productCost?: string;
  searchKeywords?: string;
  vendorName?: string;
  priceFromVendor?: string;
  samplingTime?: string;
  productionTime?: string;
  remarks?: string;
  buyerSessionNotes?: string;
  exclusiveFor?: string;
  image?: string;
  images?: any[];
  stockStatus?: string;
  fullDetails?: Record<string, any>;
  createdAt?: string;
  addedDate?: string;
}

export type ThemeId = "obsidian" | "studio" | "earth" | "teal" | "navy" | string;

export interface DeckTheme {
  id: string;
  name: string;
  tagline: string;
  badge: string;
  swatch: {
    primary: string;
    accent: string;
    card: string;
    isDark: boolean;
  };
  cover: {
    bg: string;
    titleColor: string;
    subtitleColor: string;
    accentColor: string;
    badgeBg: string;
    badgeText: string;
    cardBg: string;
    cardBorder: string;
    cardText: string;
    footerText: string;
  };
  product: {
    bg: string;
    titleColor: string;
    categoryColor: string;
    skuColor: string;
    priceColor: string;
    priceCardBg: string;
    priceCardBorder: string;
    tableBg: string;
    tableBorder: string;
    tableLabelColor: string;
    tableValColor: string;
    tableHighlightColor: string;
    imgBorderColor: string;
    footerLineColor: string;
    footerTextColor: string;
  };
  closing: {
    bg: string;
    titleColor: string;
    subtitleColor: string;
    cardBg: string;
    cardBorder: string;
    cardText: string;
  };
}

export const DECK_THEMES: Record<ThemeId, DeckTheme> = {
  obsidian: {
    id: "obsidian",
    name: "Executive Obsidian",
    tagline: "Luxury Midnight Slate & Amber Gold",
    badge: "LUXURY EXPORT",
    swatch: {
      primary: "#0f172a",
      accent: "#f59e0b",
      card: "#1e293b",
      isDark: true,
    },
    cover: {
      bg: "0F172A",
      titleColor: "FFFFFF",
      subtitleColor: "CBD5E1",
      accentColor: "F59E0B",
      badgeBg: "D97706",
      badgeText: "FFFFFF",
      cardBg: "1E293B",
      cardBorder: "334155",
      cardText: "94A3B8",
      footerText: "64748B",
    },
    product: {
      bg: "0F172A",
      titleColor: "FFFFFF",
      categoryColor: "F59E0B",
      skuColor: "94A3B8",
      priceColor: "F59E0B",
      priceCardBg: "1E293B",
      priceCardBorder: "334155",
      tableBg: "1E293B",
      tableBorder: "334155",
      tableLabelColor: "94A3B8",
      tableValColor: "F1F5F9",
      tableHighlightColor: "F59E0B",
      imgBorderColor: "334155",
      footerLineColor: "334155",
      footerTextColor: "64748B",
    },
    closing: {
      bg: "0F172A",
      titleColor: "FFFFFF",
      subtitleColor: "CBD5E1",
      cardBg: "1E293B",
      cardBorder: "334155",
      cardText: "E2E8F0",
    },
  },
  studio: {
    id: "studio",
    name: "Studio Minimalist",
    tagline: "Clean Editorial White & Charcoal",
    badge: "NORDIC CLEAN",
    swatch: {
      primary: "#ffffff",
      accent: "#18181b",
      card: "#f4f4f5",
      isDark: false,
    },
    cover: {
      bg: "FFFFFF",
      titleColor: "09090B",
      subtitleColor: "52525B",
      accentColor: "18181B",
      badgeBg: "18181B",
      badgeText: "FFFFFF",
      cardBg: "F4F4F5",
      cardBorder: "E4E4E7",
      cardText: "52525B",
      footerText: "71717A",
    },
    product: {
      bg: "FFFFFF",
      titleColor: "09090B",
      categoryColor: "18181B",
      skuColor: "71717A",
      priceColor: "09090B",
      priceCardBg: "F4F4F5",
      priceCardBorder: "E4E4E7",
      tableBg: "FAFAFA",
      tableBorder: "E4E4E7",
      tableLabelColor: "52525B",
      tableValColor: "09090B",
      tableHighlightColor: "18181B",
      imgBorderColor: "E4E4E7",
      footerLineColor: "E4E4E7",
      footerTextColor: "71717A",
    },
    closing: {
      bg: "FFFFFF",
      titleColor: "09090B",
      subtitleColor: "52525B",
      cardBg: "F4F4F5",
      cardBorder: "E4E4E7",
      cardText: "27272A",
    },
  },
  earth: {
    id: "earth",
    name: "Heritage Teak",
    tagline: "Warm Artisan Wood, Taupe & Espresso",
    badge: "HANDCRAFTED",
    swatch: {
      primary: "#291811",
      accent: "#b45309",
      card: "#fbf7f0",
      isDark: false,
    },
    cover: {
      bg: "1C120C",
      titleColor: "FFFBEB",
      subtitleColor: "D6C7B2",
      accentColor: "D97706",
      badgeBg: "B45309",
      badgeText: "FFFFFF",
      cardBg: "2E1D14",
      cardBorder: "452B1E",
      cardText: "D6C7B2",
      footerText: "8C7262",
    },
    product: {
      bg: "FFFDF9",
      titleColor: "291811",
      categoryColor: "B45309",
      skuColor: "785A48",
      priceColor: "B45309",
      priceCardBg: "FBF7F0",
      priceCardBorder: "EADBC8",
      tableBg: "FBF7F0",
      tableBorder: "EADBC8",
      tableLabelColor: "785A48",
      tableValColor: "291811",
      tableHighlightColor: "B45309",
      imgBorderColor: "EADBC8",
      footerLineColor: "EADBC8",
      footerTextColor: "8C7262",
    },
    closing: {
      bg: "1C120C",
      titleColor: "FFFBEB",
      subtitleColor: "D6C7B2",
      cardBg: "2E1D14",
      cardBorder: "452B1E",
      cardText: "FFFBEB",
    },
  },
  teal: {
    id: "teal",
    name: "Architectural Teal",
    tagline: "Modern Industrial Slate & Vibrant Teal",
    badge: "FACTORY SPEC",
    swatch: {
      primary: "#0f172a",
      accent: "#0d9488",
      card: "#f0fdfa",
      isDark: false,
    },
    cover: {
      bg: "0F172A",
      titleColor: "FFFFFF",
      subtitleColor: "CBD5E1",
      accentColor: "0D9488",
      badgeBg: "0D9488",
      badgeText: "FFFFFF",
      cardBg: "132338",
      cardBorder: "1E3A5F",
      cardText: "94A3B8",
      footerText: "64748B",
    },
    product: {
      bg: "FFFFFF",
      titleColor: "0F172A",
      categoryColor: "0D9488",
      skuColor: "64748B",
      priceColor: "0D9488",
      priceCardBg: "F0FDFA",
      priceCardBorder: "CCFBF1",
      tableBg: "F8FAFC",
      tableBorder: "E2E8F0",
      tableLabelColor: "475569",
      tableValColor: "0F172A",
      tableHighlightColor: "0D9488",
      imgBorderColor: "E2E8F0",
      footerLineColor: "E2E8F0",
      footerTextColor: "94A3B8",
    },
    closing: {
      bg: "0F172A",
      titleColor: "FFFFFF",
      subtitleColor: "CBD5E1",
      cardBg: "132338",
      cardBorder: "1E3A5F",
      cardText: "E2E8F0",
    },
  },
  navy: {
    id: "navy",
    name: "Corporate Royal",
    tagline: "Classic Navy & Sapphire Global Procurement",
    badge: "GLOBAL PROCUREMENT",
    swatch: {
      primary: "#0a192f",
      accent: "#1d4ed8",
      card: "#eff6ff",
      isDark: false,
    },
    cover: {
      bg: "0A192F",
      titleColor: "FFFFFF",
      subtitleColor: "94A3B8",
      accentColor: "38BDF8",
      badgeBg: "2563EB",
      badgeText: "FFFFFF",
      cardBg: "112240",
      cardBorder: "233554",
      cardText: "94A3B8",
      footerText: "64748B",
    },
    product: {
      bg: "FFFFFF",
      titleColor: "0A192F",
      categoryColor: "1D4ED8",
      skuColor: "475569",
      priceColor: "1D4ED8",
      priceCardBg: "EFF6FF",
      priceCardBorder: "DBEAFE",
      tableBg: "F8FAFC",
      tableBorder: "E2E8F0",
      tableLabelColor: "475569",
      tableValColor: "0A192F",
      tableHighlightColor: "1D4ED8",
      imgBorderColor: "E2E8F0",
      footerLineColor: "E2E8F0",
      footerTextColor: "94A3B8",
    },
    closing: {
      bg: "0A192F",
      titleColor: "FFFFFF",
      subtitleColor: "94A3B8",
      cardBg: "112240",
      cardBorder: "233554",
      cardText: "E2E8F0",
    },
  },
};

export interface PresentationFieldsConfig {
  includeCoverSlide: boolean;
  includeClosingSlide: boolean;
  includePricing: boolean;
  includeMoq: boolean;
  includeSku: boolean;
  includeCategory: boolean;
  includeCollection: boolean;
  includeMaterial: boolean;
  includeWoodFinish: boolean;
  includeMetalFinish: boolean;
  includeDimensions: boolean;
  includeAssembly: boolean;
  includeCbm: boolean;
  includeContainerQty: boolean;
  includeStockStatus: boolean;
}

export const DEFAULT_PRESENTATION_FIELDS: PresentationFieldsConfig = {
  includeCoverSlide: true,
  includeClosingSlide: true,
  includePricing: true,
  includeMoq: true,
  includeSku: true,
  includeCategory: true,
  includeCollection: true,
  includeMaterial: true,
  includeWoodFinish: true,
  includeMetalFinish: true,
  includeDimensions: true,
  includeAssembly: true,
  includeCbm: true,
  includeContainerQty: true,
  includeStockStatus: true,
};

export function convertMasterThemeToDeckTheme(mt: any): DeckTheme {
  const cleanHex = (c: string) => (c || "").replace(/^#/, "").toUpperCase();
  const isDark = Boolean(mt.is_dark);
  const primary = cleanHex(mt.primary_color) || (isDark ? "0F172A" : "F8FAFC");
  const accent = cleanHex(mt.accent_color) || "F59E0B";
  const card = cleanHex(mt.card_bg) || (isDark ? "1E293B" : "FFFFFF");
  const text = cleanHex(mt.text_color) || (isDark ? "FFFFFF" : "0F172A");

  return {
    id: mt.id || "custom",
    name: mt.name,
    tagline: mt.tagline || "",
    badge: mt.badge || "CUSTOM MASTER",
    swatch: {
      primary: `#${primary}`,
      accent: `#${accent}`,
      card: `#${card}`,
      isDark,
    },
    cover: {
      bg: primary,
      titleColor: text,
      subtitleColor: isDark ? "CBD5E1" : "475569",
      accentColor: accent,
      badgeBg: accent,
      badgeText: "FFFFFF",
      cardBg: card,
      cardBorder: isDark ? "334155" : "E2E8F0",
      cardText: isDark ? "94A3B8" : "475569",
      footerText: isDark ? "64748B" : "94A3B8",
    },
    product: {
      bg: primary,
      titleColor: text,
      categoryColor: accent,
      skuColor: isDark ? "94A3B8" : "64748B",
      priceColor: accent,
      priceCardBg: card,
      priceCardBorder: accent,
      tableBg: card,
      tableBorder: isDark ? "334155" : "E2E8F0",
      tableLabelColor: isDark ? "94A3B8" : "64748B",
      tableValColor: text,
      tableHighlightColor: accent,
      imgBorderColor: isDark ? "334155" : "E2E8F0",
      footerLineColor: isDark ? "334155" : "E2E8F0",
      footerTextColor: isDark ? "64748B" : "94A3B8",
    },
    closing: {
      bg: primary,
      titleColor: text,
      subtitleColor: isDark ? "CBD5E1" : "475569",
      cardBg: card,
      cardBorder: isDark ? "334155" : "E2E8F0",
      cardText: isDark ? "94A3B8" : "475569",
    },
  };
}

export interface PptExportOptions {
  themeId?: ThemeId;
  customTheme?: DeckTheme;
  frontPageImageUrl?: string;
  frontPageOverlayText?: boolean;
  frontPageTextTheme?: "light" | "dark";
  customerName?: string;
  deckTitle?: string;
  includePricing?: boolean;
  fields?: Partial<PresentationFieldsConfig>;
  selectedAttributes?: string[];
  onProgress?: (current: number, total: number, message: string) => void;
}

interface DetailLine {
  text: string;
  isTitle?: boolean;
}

function truncateText(val: string, maxLen = 140): string {
  const s = val.replace(/\s+/g, " ").trim();
  if (s.length <= maxLen) return s;
  return `${s.slice(0, maxLen - 1).trimEnd()}…`;
}

function buildProductDetailLines(
  p: CatalogProductItem,
  fields: PresentationFieldsConfig,
  selectedAttributes?: string[]
): DetailLine[] {
  const fd = p.fullDetails || {};
  const hasSelectedList = Array.isArray(selectedAttributes) && selectedAttributes.length > 0;
  const attrSet = hasSelectedList ? new Set(selectedAttributes) : null;
  const hasAttr = (name: string) => (attrSet ? attrSet.has(name) : false);

  const lines: DetailLine[] = [];

  if (fields.includeSku !== false) {
    lines.push({
      text: `ITEM CODE:- ${String(p.sku || p.id || "-").trim()}`,
      isTitle: true,
    });
  }

  if (fields.includeDimensions) {
    const rawSize = String(p.sizeCm || p.dimensions || fd.sizeCm || "").trim();
    const formattedSize = rawSize
      ? /cm\.?$/i.test(rawSize)
        ? rawSize
        : `${rawSize}cm.`
      : "-";
    lines.push({ text: `SIZE:- ${formattedSize}` });
  }

  if (hasAttr("Product Name")) {
    const nameVal = String(p.name || fd.productName || "").trim();
    if (nameVal) lines.push({ text: `NAME:- ${nameVal}` });
  }

  if (fields.includeMaterial) {
    const materialLine = String(p.material || fd.material || "").trim().toUpperCase();
    if (materialLine) lines.push({ text: materialLine });
  }

  const woodFin = fields.includeWoodFinish
    ? String(p.woodFinish || fd.woodFinish || "").trim()
    : "";
  const metalFin = fields.includeMetalFinish
    ? String(p.metalFinish || fd.metalFinish || "").trim()
    : "";
  const finishParts = [woodFin, metalFin].filter(
    (v) => v && v.toLowerCase() !== "n/a" && v.toLowerCase() !== "none"
  );
  if (finishParts.length > 0) {
    lines.push({ text: finishParts.join(" / ") });
  }

  if (hasAttr("Color")) {
    const colorVal = String(p.color || fd.color || "").trim();
    if (colorVal) lines.push({ text: `COLOR:- ${colorVal}` });
  }

  if (fields.includeCbm) {
    const cbmRaw = p.cbm != null && p.cbm !== 0 ? p.cbm : fd.cbm;
    const cbmNum = Number(cbmRaw || 0);
    lines.push({ text: `CBM:- ${Number.isFinite(cbmNum) ? cbmNum.toFixed(3) : "0.000"}` });
  }

  if (fields.includePricing) {
    const priceRaw = p.fobPriceUsd != null && p.fobPriceUsd !== 0 ? p.fobPriceUsd : fd.sellingPriceVal;
    const priceNum = Number(priceRaw || 0);
    lines.push({
      text: priceNum > 0 ? `PRICE: ${priceNum.toFixed(2)} USD` : "PRICE: —",
    });
  }

  if (fields.includeMoq) {
    const moqRaw = p.moq != null && p.moq !== 0 ? p.moq : fd.moq;
    const moqNum = Number(moqRaw || 0);
    lines.push({
      text: moqNum > 0 ? `MOQ: ${moqNum}` : "MOQ: —",
    });
  }

  if (fields.includeCollection) {
    const collectionVal = String(p.collectionName || fd.collectionName || "").trim();
    if (collectionVal) lines.push({ text: collectionVal });
  }

  if (fields.includeAssembly) {
    const assemblyVal = String(p.assembledKd || fd.assembledKd || "").trim();
    if (assemblyVal) lines.push({ text: assemblyVal });
  }

  if (fields.includeContainerQty) {
    if (!hasSelectedList || hasAttr("40'ft GP")) {
      const gp40Raw = p.gp40ft != null && p.gp40ft !== 0 ? p.gp40ft : fd.ft40Gp;
      const gp40Num = Number(gp40Raw || 0);
      if (gp40Num > 0) lines.push({ text: `40ft GP: ${gp40Num}` });
    }
    if (!hasSelectedList || hasAttr("Loadability (40'ft HC)")) {
      const hc40Val = String(p.loadability40hc || fd.loadability40ftHc || fd.loadability40hc || "").trim();
      if (hc40Val) lines.push({ text: `40ft HC: ${hc40Val}` });
    }
    if (!hasSelectedList || hasAttr("20'ft")) {
      const ft20Val = String(p.container20ft || fd.ft20 || fd.container20ft || "").trim();
      if (ft20Val) lines.push({ text: `20ft: ${ft20Val}` });
    }
  }

  if (hasAttr("Production Technique")) {
    const val = String(p.productionTechnique || fd.productionTechnique || "").trim();
    if (val) lines.push({ text: `TECHNIQUE: ${val}` });
  }
  if (hasAttr("Sampling Time")) {
    const val = String(p.samplingTime || fd.samplingTime || "").trim();
    if (val) lines.push({ text: `SAMPLING: ${val}` });
  }
  if (hasAttr("Production Time")) {
    const val = String(p.productionTime || fd.productionTime || "").trim();
    if (val) lines.push({ text: `PRODUCTION: ${val}` });
  }
  if (hasAttr("Remarks")) {
    const val = String(p.remarks || fd.remarks || "").trim();
    if (val) lines.push({ text: `REMARKS: ${truncateText(val, 140)}` });
  }
  if (hasAttr("Buyer session notes")) {
    const val = String(p.buyerSessionNotes || fd.buyerSessionNotes || "").trim();
    if (val) lines.push({ text: `NOTES: ${truncateText(val, 140)}` });
  }

  return lines;
}

function estimateBlockHeightInches(
  lines: DetailLine[],
  widthIn: number,
  bodyFontPt: number,
  titleFontPt: number,
  lineSpacingPt: number
): number {
  let totalPts = 0;
  for (const line of lines) {
    const fontPt = line.isTitle ? titleFontPt : bodyFontPt;
    const charsPerLine = Math.max(10, Math.floor((widthIn * 72) / (fontPt * 0.62)));
    const wrappedLines = Math.max(1, Math.ceil(line.text.length / charsPerLine));
    const perLinePts = Math.max(lineSpacingPt, fontPt * 1.28);
    totalPts += wrappedLines * perLinePts;
  }
  return totalPts / 72 + 0.14;
}

/**
 * Safely converts an image URL or blob into a Base64 data URL.
 * Falls back gracefully to null if CORS or network issues occur.
 */
async function toBase64DataUrl(url: string): Promise<string | null> {
  if (!url || typeof url !== "string") return null;
  if (url.startsWith("data:image/")) return url;

  // 1. Try standard fetch with CORS
  try {
    const res = await fetch(url, { mode: "cors" });
    if (res.ok) {
      const blob = await res.blob();
      return await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onloadend = () => resolve(reader.result as string);
        reader.onerror = reject;
        reader.readAsDataURL(blob);
      });
    }
  } catch {
    // Continue to canvas fallback
  }

  // 2. Try Image canvas conversion
  try {
    return await new Promise<string | null>((resolve) => {
      const img = new Image();
      img.crossOrigin = "anonymous";
      img.onload = () => {
        try {
          const canvas = document.createElement("canvas");
          canvas.width = img.naturalWidth || 600;
          canvas.height = img.naturalHeight || 450;
          const ctx = canvas.getContext("2d");
          if (ctx) {
            ctx.drawImage(img, 0, 0);
            resolve(canvas.toDataURL("image/jpeg", 0.85));
          } else {
            resolve(null);
          }
        } catch {
          resolve(null);
        }
      };
      img.onerror = () => resolve(null);
      // Timeout safeguard so export never hangs
      setTimeout(() => resolve(null), 3000);
      img.src = url;
    });
  } catch {
    return null;
  }
}

/**
 * Generates and downloads a presentation-ready 16:9 B2B PowerPoint (.pptx) deck
 * with dynamic executive theme customization.
 */
export async function generateProductPptx(
  products: CatalogProductItem[],
  options: PptExportOptions = {}
): Promise<void> {
  const {
    themeId = "obsidian",
    customerName = "Global Sourcing Partner",
    deckTitle = "Curated Product Presentation Deck",
    includePricing = true,
    onProgress,
  } = options;

  const fields: PresentationFieldsConfig = {
    ...DEFAULT_PRESENTATION_FIELDS,
    ...(options.includePricing !== undefined ? { includePricing: options.includePricing } : {}),
    ...(options.fields || {}),
  };

  const theme = options.customTheme || DECK_THEMES[themeId] || DECK_THEMES.obsidian;

  if (!products || products.length === 0) {
    throw new Error("No products selected to generate PowerPoint presentation.");
  }

  const includeCover = Boolean(options.frontPageImageUrl);
  const totalDeckSlides = (includeCover ? 1 : 0) + products.length;
  let slideNumber = 0;

  onProgress?.(0, totalDeckSlides, `Preparing Laxmi Ideal Interiors Catalogue...`);

  const pptx = new pptxgen();
  pptx.layout = "LAYOUT_16x9";
  pptx.author = "Laxmi Ideal Interiors";
  pptx.company = "Laxmi Ideal Interiors";
  pptx.title = `Laxmi Ideal Interiors - ${deckTitle}`;
  pptx.subject = `Product Catalogue (${customerName || "Buyer"})`;

  const totalCbm = products.reduce((acc, p) => acc + (Number(p.cbm) || 0), 0);

  // Pre-load Laxmi Ideal Interiors bottom-right logo once
  const laxmiLogoBase64 = await toBase64DataUrl("/logo.jpg");

  // Helper: extract ordered image URLs for a product (respecting custom #1, #2, #3 order)
  const extractOrderedProductImages = (item: CatalogProductItem): string[] => {
    const out: string[] = [];
    const pushUrl = (raw: any) => {
      const u =
        typeof raw === "string"
          ? raw.trim()
          : String(raw?.previewUrl || raw?.url || raw?.src || "").trim();
      if (u && !out.includes(u)) out.push(u);
    };
    if (Array.isArray(item.images) && item.images.length > 0) {
      const sorted = [...item.images].sort((a: any, b: any) =>
        a?.isMain ? -1 : b?.isMain ? 1 : 0
      );
      sorted.forEach(pushUrl);
    }
    if (item.image) pushUrl(item.image);
    return out;
  };

  // -------------------------------------------------------------
  // OPTIONAL COVER SLIDE (only if user explicitly selected a custom Front Page)
  // -------------------------------------------------------------
  if (includeCover) {
    slideNumber++;
    onProgress?.(slideNumber, totalDeckSlides, "Creating Cover Slide...");
    const coverSlide = pptx.addSlide();

    if (options.frontPageImageUrl) {
      const base64Cover = await toBase64DataUrl(options.frontPageImageUrl);
      if (base64Cover) {
        coverSlide.addImage({
          data: base64Cover,
          x: 0,
          y: 0,
          w: 10.0,
          h: 5.625,
          sizing: { type: "cover", w: 10.0, h: 5.625 },
        });
      } else {
        try {
          coverSlide.addImage({
            path: options.frontPageImageUrl,
            x: 0,
            y: 0,
            w: 10.0,
            h: 5.625,
          });
        } catch {
          coverSlide.background = { color: theme.cover.bg };
        }
      }

      // If user chose NOT to overlay text, we keep the cover pure artwork
      if (options.frontPageOverlayText !== false) {
        const isWhiteText = options.frontPageTextTheme !== "dark";
        const titleColor = isWhiteText ? "FFFFFF" : "0F172A";
        const subtitleColor = isWhiteText ? "E2E8F0" : "334155";
        const accentColor = theme.cover.accentColor;

        // Semi-transparent scrim for legibility
        coverSlide.addShape(pptx.ShapeType.rect, {
          x: 0,
          y: 0,
          w: 10.0,
          h: 5.625,
          fill: { color: isWhiteText ? "000000" : "FFFFFF", transparency: 65 },
        });

        // Header Subtitle & Badge
        coverSlide.addText("LII EXPORTS • B2B EXPORT CATALOGUE", {
          x: 0.8,
          y: 0.8,
          w: 6.0,
          h: 0.4,
          fontSize: 11,
          bold: true,
          color: accentColor,
        });

        coverSlide.addText(theme.badge, {
          x: 7.2,
          y: 0.75,
          w: 2.2,
          h: 0.35,
          fontSize: 9,
          bold: true,
          color: theme.cover.badgeText,
          align: "center",
          fill: { color: theme.cover.badgeBg },
          shape: pptx.ShapeType.roundRect,
        });

        // Main Deck Title
        coverSlide.addText(deckTitle, {
          x: 0.8,
          y: 1.4,
          w: 8.6,
          h: 1.1,
          fontSize: 32,
          bold: true,
          color: titleColor,
          lineSpacing: 38,
        });

        // Customer sub-heading
        coverSlide.addText(`Prepared for ${customerName} • ${products.length} Curated Product${products.length > 1 ? "s" : ""}`, {
          x: 0.8,
          y: 2.6,
          w: 8.6,
          h: 0.45,
          fontSize: 13,
          color: subtitleColor,
        });

        // Summary Metrics Card
        coverSlide.addShape(pptx.ShapeType.roundRect, {
          x: 0.8,
          y: 3.3,
          w: 8.4,
          h: 1.1,
          fill: { color: isWhiteText ? "0F172A" : "FFFFFF", transparency: 20 },
          line: { color: isWhiteText ? "334155" : "E2E8F0", width: 1 },
        });

        const pricingNote = fields.includePricing ? "FOB Pricing & MOQ Included" : "Specs & Dimensions (Pricing Confidential)";

        coverSlide.addText(
          `Total Selected Volume: ${totalCbm.toFixed(2)} m³   |   Total Products: ${products.length} Items   |   Port: FOB Mundra/Pipavav, India\n${pricingNote}`,
          {
            x: 1.0,
            y: 3.45,
            w: 8.0,
            h: 0.8,
            fontSize: 11,
            color: isWhiteText ? "CBD5E1" : "334155",
            align: "center",
            valign: "middle",
          }
        );

        // Footer
        coverSlide.addText("Confidential B2B Presentation • LII Exports Jodhpur • All Rights Reserved", {
          x: 0.8,
          y: 4.9,
          w: 8.4,
          h: 0.3,
          fontSize: 9,
          color: isWhiteText ? "94A3B8" : "64748B",
        });
      }
    } else {
      // Standard themed vector cover
      coverSlide.background = { color: theme.cover.bg };

      // Header Subtitle & Badge
      coverSlide.addText("LII EXPORTS • B2B EXPORT CATALOGUE", {
        x: 0.8,
        y: 0.8,
        w: 6.0,
        h: 0.4,
        fontSize: 11,
        bold: true,
        color: theme.cover.accentColor,
      });

      coverSlide.addText(theme.badge, {
        x: 7.2,
        y: 0.75,
        w: 2.2,
        h: 0.35,
        fontSize: 9,
        bold: true,
        color: theme.cover.badgeText,
        align: "center",
        fill: { color: theme.cover.badgeBg },
        shape: pptx.ShapeType.roundRect,
      });

      // Main Deck Title
      coverSlide.addText(deckTitle, {
        x: 0.8,
        y: 1.4,
        w: 8.6,
        h: 1.1,
        fontSize: 32,
        bold: true,
        color: theme.cover.titleColor,
        lineSpacing: 38,
      });

      // Customer sub-heading
      coverSlide.addText(`Prepared for ${customerName} • ${products.length} Curated Product${products.length > 1 ? "s" : ""}`, {
        x: 0.8,
        y: 2.6,
        w: 8.6,
        h: 0.45,
        fontSize: 13,
        color: theme.cover.subtitleColor,
      });

      // Summary Metrics Card
      coverSlide.addShape(pptx.ShapeType.roundRect, {
        x: 0.8,
        y: 3.3,
        w: 8.4,
        h: 1.1,
        fill: { color: theme.cover.cardBg },
        line: { color: theme.cover.cardBorder, width: 1 },
      });

      const pricingNote = fields.includePricing ? "FOB Pricing & MOQ Included" : "Specs & Dimensions (Pricing Confidential)";

      coverSlide.addText(
        `Total Selected Volume: ${totalCbm.toFixed(2)} m³   |   Total Products: ${products.length} Items   |   Port: FOB Mundra/Pipavav, India\n${pricingNote}`,
        {
          x: 1.0,
          y: 3.45,
          w: 8.0,
          h: 0.8,
          fontSize: 11,
          color: theme.cover.cardText,
          align: "center",
          valign: "middle",
        }
      );

      // Footer
      coverSlide.addText("Confidential B2B Presentation • LII Exports Jodhpur • All Rights Reserved", {
        x: 0.8,
        y: 4.9,
        w: 8.4,
        h: 0.3,
        fontSize: 9,
        color: theme.cover.footerText,
      });
    }
  }

  // -------------------------------------------------------------
  // PRODUCT SLIDES — OFFICIAL LAXMI IDEAL INTERIORS CATALOGUE FORMAT
  // -------------------------------------------------------------
  for (let idx = 0; idx < products.length; idx++) {
    const p = products[idx];
    slideNumber++;
    onProgress?.(slideNumber, totalDeckSlides, `Building Slide ${slideNumber} (${p.sku || p.id})...`);

    const pSlide = pptx.addSlide();
    pSlide.background = { color: "FFFFFF" };

    // Top & Bottom thin warm brown horizontal lines (#8C735B)
    pSlide.addShape(pptx.ShapeType.line, {
      x: 0.0,
      y: 0.28,
      w: 9.52,
      h: 0,
      line: { color: "8C735B", width: 1.25 },
    });
    pSlide.addShape(pptx.ShapeType.line, {
      x: 0.0,
      y: 5.34,
      w: 9.52,
      h: 0,
      line: { color: "8C735B", width: 1.25 },
    });

    // Resolve ordered product images (#1 Left Hero, #2 Top-Right Angle, #3 Top-Right Close-up)
    const orderedUrls = extractOrderedProductImages(p);
    const img1Base64 = orderedUrls[0] ? await toBase64DataUrl(orderedUrls[0]) : null;
    const img2Base64 = orderedUrls[1] ? await toBase64DataUrl(orderedUrls[1]) : null;
    const img3Base64 = orderedUrls[2] ? await toBase64DataUrl(orderedUrls[2]) : null;

    // 1. Left Hero Photo (Position #1)
    if (img1Base64) {
      try {
        pSlide.addImage({
          data: img1Base64,
          x: 0.0,
          y: 0.36,
          w: 4.58,
          h: 4.90,
          sizing: { type: "contain", w: 4.58, h: 4.90 },
        });
      } catch {
        // ignore broken image
      }
    } else {
      pSlide.addShape(pptx.ShapeType.rect, {
        x: 0.0,
        y: 0.36,
        w: 4.58,
        h: 4.90,
        fill: { color: "F8F5F2" },
        line: { color: "E5DED6", width: 0.75 },
      });
      pSlide.addText(p.name || p.sku || "Product Image", {
        x: 0.3,
        y: 2.5,
        w: 4.0,
        h: 0.6,
        fontSize: 13,
        color: "8C735B",
        align: "center",
      });
    }

    // Build detail lines first so secondary image & text areas scale safely inside borders
    const detailLines = buildProductDetailLines(p, fields, options.selectedAttributes);
    const secImgH = detailLines.length > 10 ? 1.52 : detailLines.length > 6 ? 1.72 : 1.92;
    const secImgY = 0.42;

    // 2. Top-Right Secondary Photo (Position #2) & Detail Photo (Position #3)
    if (img2Base64 && img3Base64) {
      try {
        pSlide.addImage({
          data: img2Base64,
          x: 4.72,
          y: secImgY,
          w: 2.80,
          h: secImgH,
          sizing: { type: "contain", w: 2.80, h: secImgH },
        });
      } catch {
        // ignore
      }
      try {
        pSlide.addImage({
          data: img3Base64,
          x: 7.62,
          y: secImgY,
          w: 1.90,
          h: secImgH,
          sizing: { type: "contain", w: 1.90, h: secImgH },
        });
      } catch {
        // ignore
      }
    } else if (img2Base64) {
      try {
        pSlide.addImage({
          data: img2Base64,
          x: 4.82,
          y: secImgY,
          w: 4.60,
          h: secImgH,
          sizing: { type: "contain", w: 4.60, h: secImgH },
        });
      } catch {
        // ignore
      }
    }

    // 3. Lower-Right Product Details Block (Strictly inside y=0.28..5.34 borders & clear of logo)
    const SAFE_TEXT_BOTTOM_Y = 5.18;
    const textTopY = img2Base64 ? secImgY + secImgH + 0.14 : 0.85;
    const availableH = Math.max(1.2, SAFE_TEXT_BOTTOM_Y - textTopY);

    const singleColW = 3.35; // x=5.05..8.40, strictly clear of bottom-right logo at x=8.50
    const singleColScales = [
      { title: 13.5, body: 11.5, spacing: 18 },
      { title: 12.5, body: 10.5, spacing: 15.5 },
      { title: 11.5, body: 9.5, spacing: 13.5 },
      { title: 10.5, body: 8.8, spacing: 12 },
    ];

    const matchedSingleScale = singleColScales.find(
      (s) => estimateBlockHeightInches(detailLines, singleColW, s.body, s.title, s.spacing) <= availableH
    );

    const makeTextRuns = (lines: DetailLine[], bodyPt: number, titlePt: number) =>
      lines.map((line, i) => ({
        text: line.text,
        options: {
          bold: Boolean(line.isTitle),
          fontSize: line.isTitle ? titlePt : bodyPt,
          color: line.isTitle ? "000000" : "1A1A1A",
          fontFace: "Century Gothic",
          breakLine: i < lines.length - 1,
        },
      }));

    if (matchedSingleScale || detailLines.length <= 2) {
      const scale = matchedSingleScale || singleColScales[singleColScales.length - 1];
      pSlide.addText(makeTextRuns(detailLines, scale.body, scale.title), {
        x: 5.05,
        y: textTopY,
        w: singleColW,
        h: availableH,
        valign: "top",
        align: "left",
        lineSpacing: scale.spacing,
        margin: 2,
        fit: "shrink",
        wrap: true,
      });
    } else {
      // Automatic 2-column fallback for many selected details / long text
      const titleLine = detailLines.find((l) => l.isTitle);
      const bodyLines = detailLines.filter((l) => !l.isTitle);
      let colTopY = textTopY;

      if (titleLine) {
        pSlide.addText(titleLine.text, {
          x: 4.78,
          y: textTopY,
          w: 4.68,
          h: 0.30,
          bold: true,
          fontSize: 12,
          color: "000000",
          fontFace: "Century Gothic",
          valign: "top",
          align: "left",
          margin: 2,
          fit: "shrink",
          wrap: true,
        });
        colTopY = textTopY + 0.30;
      }

      const leftH = Math.max(1.2, SAFE_TEXT_BOTTOM_Y - colTopY);
      const rightH = Math.max(1.2, 4.54 - colTopY); // Stay strictly above logo at y=4.64
      const leftW = 2.32;
      const rightW = 2.30;
      const splitIdx = Math.max(1, Math.ceil(bodyLines.length * 0.6));
      const leftLines = bodyLines.slice(0, splitIdx);
      const rightLines = bodyLines.slice(splitIdx);

      const twoColScales = [
        { body: 10, spacing: 14 },
        { body: 9, spacing: 12.5 },
        { body: 8.2, spacing: 11 },
        { body: 7.5, spacing: 10 },
        { body: 7, spacing: 9.2 },
      ];

      const matchedTwoScale =
        twoColScales.find(
          (s) =>
            estimateBlockHeightInches(leftLines, leftW, s.body, s.body, s.spacing) <= leftH &&
            estimateBlockHeightInches(rightLines, rightW, s.body, s.body, s.spacing) <= rightH
        ) || twoColScales[twoColScales.length - 1];

      pSlide.addText(makeTextRuns(leftLines, matchedTwoScale.body, matchedTwoScale.body), {
        x: 4.78,
        y: colTopY,
        w: leftW,
        h: leftH,
        valign: "top",
        align: "left",
        lineSpacing: matchedTwoScale.spacing,
        margin: 2,
        fit: "shrink",
        wrap: true,
      });

      if (rightLines.length > 0) {
        pSlide.addText(makeTextRuns(rightLines, matchedTwoScale.body, matchedTwoScale.body), {
          x: 7.18,
          y: colTopY,
          w: rightW,
          h: rightH,
          valign: "top",
          align: "left",
          lineSpacing: matchedTwoScale.spacing,
          margin: 2,
          fit: "shrink",
          wrap: true,
        });
      }
    }

    // 4. Bottom-Right Laxmi Ideal Interiors Logo
    if (laxmiLogoBase64) {
      try {
        pSlide.addImage({
          data: laxmiLogoBase64,
          x: 8.50,
          y: 4.64,
          w: 1.00,
          h: 0.60,
          sizing: { type: "contain", w: 1.00, h: 0.60 },
        });
      } catch {
        // ignore logo failure
      }
    }
  }

  onProgress?.(totalDeckSlides, totalDeckSlides, "Downloading PowerPoint presentation (.pptx)...");

  const sanitizedFileName = `Laxmi_Ideal_Interiors_${deckTitle.replace(/[^a-zA-Z0-9_-]+/g, "_")}_${new Date().toISOString().slice(0, 10)}.pptx`;
  await pptx.writeFile({ fileName: sanitizedFileName });
}
