import * as XLSX from "xlsx";
import { axiosInstance } from "../../../services/api/axiosInstance";
import { CatalogProductItem, PresentationFieldsConfig, DEFAULT_PRESENTATION_FIELDS } from "./pptxExport";

export interface ExportExcelOptions {
  deckTitle?: string;
  customerName?: string;
  includePricing?: boolean;
  fields?: Partial<PresentationFieldsConfig>;
  paymentTerms?: string;
}

/**
 * Generates and downloads the official Laxmi Ideal Interiors "PHOTO OFFER" Excel sheet
 * with embedded Laxmi logo, green header terms block, frozen Row 9 headers, and real
 * embedded product images in Column C. Falls back to client-side XLSX if backend is offline.
 */
async function downloadPhotoOfferExcelFromBackend(
  products: CatalogProductItem[],
  options: ExportExcelOptions = {}
): Promise<boolean> {
  const { deckTitle = "PHOTO_OFFER", customerName = "", paymentTerms = "" } = options;
  try {
    const res = await axiosInstance.post(
      "/catalogue/export-photo-offer-excel",
      {
        products,
        deckTitle,
        customerName,
        paymentTerms,
      },
      { responseType: "blob" }
    );
    const blob = new Blob([res.data], {
      type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    });
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement("a");
    const sanitizedTitle =
      (customerName ? `${customerName}_` : "") +
      deckTitle.replace(/[^a-zA-Z0-9_-]/g, "_");
    a.href = url;
    a.download = `${sanitizedTitle}_PHOTO_OFFER_${new Date().toISOString().split("T")[0]}.xlsx`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => window.URL.revokeObjectURL(url), 1500);
    return true;
  } catch (err) {
    console.warn("Photo Offer backend Excel export failed, using fallback:", err);
    return false;
  }
}

export async function exportProductsToExcel(
  products: CatalogProductItem[],
  options: ExportExcelOptions = {}
): Promise<void> {
  const ok = await downloadPhotoOfferExcelFromBackend(products, options);
  if (ok) return;

  const {
    deckTitle = "LII_Product_Catalogue",
    customerName = "",
  } = options;

  // Fallback client-side Photo Offer sheet (without embedded images)
  const dataRows = products.map((item, idx) => {
    const price = Number(item.fobPriceUsd || 0);
    return {
      Category: item.category || "Furniture",
      "Sub Category": item.subCategory || "",
      Image: "",
      "Product ID": item.sku || item.id || `PROD-${idx + 1}`,
      "Collection Name": item.collectionName || "",
      Color: item.color || "",
      Material: item.material || "",
      "Size (CM)": item.sizeCm || item.dimensions || "",
      "Product Name": item.name || "",
      "Original Selling Price": price > 0 ? `USD ${price} per-piece` : "",
      "Shared Selling Price": price > 0 ? `USD ${price.toFixed(1)} per-piece` : "",
      "Metal Finish": item.metalFinish || "",
      "Wood Finish": item.woodFinish || "",
      CBM: Number((item.cbm || 0).toFixed(3)),
    };
  });

  const worksheet = XLSX.utils.json_to_sheet(dataRows);
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, "Sheet1");

  const sanitizedTitle = (customerName ? `${customerName}_` : "") + deckTitle.replace(/[^a-zA-Z0-9_-]/g, "_");
  const fileName = `${sanitizedTitle}_PHOTO_OFFER_${new Date().toISOString().split("T")[0]}.xlsx`;
  XLSX.writeFile(workbook, fileName);
}

export const CATALOGUE_TABLE_19_ATTRIBUTES = [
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
] as const;

export const DEFAULT_CATALOGUE_TABLE_ATTRIBUTES: string[] = [
  "Collection Name",
  "Color",
  "Material",
  "Size (CM)",
  "Product Name",
  "Selling Price",
  "Metal Finish",
  "Wood Finish",
  "CBM",
];

export function getCatalogueProductAttrValue(item: CatalogProductItem, attr: string): string {
  const fd = item.fullDetails || {};
  switch (attr) {
    case "Category":
      return item.category ?? fd.category ?? "";
    case "Sub Category":
      return item.subCategory ?? fd.subCategory ?? "";
    case "Collection Name":
      return item.collectionName ?? fd.collectionName ?? "";
    case "Color":
      return item.color ?? fd.color ?? "";
    case "Production Technique":
      return item.productionTechnique ?? fd.productionTechnique ?? "";
    case "Material":
      return item.material ?? fd.material ?? "";
    case "Size (CM)":
      return item.sizeCm ?? item.dimensions ?? fd.sizeCm ?? "";
    case "Product Name":
      return item.name ?? fd.productName ?? "";
    case "Assembled/KD":
      return item.assembledKd ?? fd.assembledKd ?? "";
    case "Selling Price":
      return item.fobPriceUsd != null && item.fobPriceUsd !== 0
        ? String(item.fobPriceUsd)
        : fd.sellingPriceVal
        ? String(fd.sellingPriceVal)
        : "";
    case "20'ft":
      return item.container20ft ?? fd.ft20 ?? fd.container20ft ?? "";
    case "Metal Finish":
      return item.metalFinish ?? fd.metalFinish ?? "";
    case "Wood Finish":
      return item.woodFinish ?? fd.woodFinish ?? "";
    case "CBM":
      return item.cbm != null && item.cbm !== 0 ? String(item.cbm) : fd.cbm ? String(fd.cbm) : "";
    case "Loadability (40'ft HC)":
      return item.loadability40hc ?? fd.loadability40ftHc ?? fd.loadability40hc ?? "";
    case "40'ft GP":
      return item.gp40ft != null && item.gp40ft !== 0
        ? String(item.gp40ft)
        : fd.ft40Gp
        ? String(fd.ft40Gp)
        : "";
    case "Sampling Time":
      return item.samplingTime ?? fd.samplingTime ?? "";
    case "Production Time":
      return item.productionTime ?? fd.productionTime ?? "";
    case "MOQ":
      return item.moq != null && item.moq !== 0 ? String(item.moq) : fd.moq ? String(fd.moq) : "";
    case "Remarks":
      return item.remarks ?? fd.remarks ?? "";
    case "Buyer session notes":
      return item.buyerSessionNotes ?? fd.buyerSessionNotes ?? "";
    default:
      return "";
  }
}

export function applyCatalogueProductAttrEdit(
  item: CatalogProductItem,
  attr: string,
  rawVal: string
): CatalogProductItem {
  const val = rawVal;
  const nextFd = { ...(item.fullDetails || {}) };
  const next: CatalogProductItem = { ...item, fullDetails: nextFd };

  switch (attr) {
    case "Category":
      next.category = val;
      nextFd.category = val;
      break;
    case "Sub Category":
      next.subCategory = val;
      nextFd.subCategory = val;
      break;
    case "Collection Name":
      next.collectionName = val;
      nextFd.collectionName = val;
      break;
    case "Color":
      next.color = val;
      nextFd.color = val;
      break;
    case "Production Technique":
      next.productionTechnique = val;
      nextFd.productionTechnique = val;
      break;
    case "Material":
      next.material = val;
      nextFd.material = val;
      break;
    case "Size (CM)":
      next.sizeCm = val;
      next.dimensions = val;
      nextFd.sizeCm = val;
      break;
    case "Product Name":
      next.name = val;
      nextFd.productName = val;
      break;
    case "Assembled/KD":
      next.assembledKd = val;
      nextFd.assembledKd = val;
      break;
    case "Selling Price": {
      const cleaned = val.replace(/[^0-9.-]/g, "");
      const num = cleaned ? Number(cleaned) : 0;
      next.fobPriceUsd = isNaN(num) ? 0 : num;
      nextFd.sellingPriceVal = cleaned;
      break;
    }
    case "20'ft":
      next.container20ft = val;
      nextFd.ft20 = val;
      break;
    case "Metal Finish":
      next.metalFinish = val;
      nextFd.metalFinish = val;
      break;
    case "Wood Finish":
      next.woodFinish = val;
      nextFd.woodFinish = val;
      break;
    case "CBM": {
      const cleaned = val.replace(/[^0-9.-]/g, "");
      const num = cleaned ? Number(cleaned) : 0;
      next.cbm = isNaN(num) ? 0 : num;
      nextFd.cbm = cleaned;
      break;
    }
    case "Loadability (40'ft HC)":
      next.loadability40hc = val;
      nextFd.loadability40ftHc = val;
      break;
    case "40'ft GP": {
      const cleaned = val.replace(/[^0-9.-]/g, "");
      const num = cleaned ? Number(cleaned) : 0;
      next.gp40ft = isNaN(num) ? 0 : num;
      nextFd.ft40Gp = cleaned;
      break;
    }
    case "Sampling Time":
      next.samplingTime = val;
      nextFd.samplingTime = val;
      break;
    case "Production Time":
      next.productionTime = val;
      nextFd.productionTime = val;
      break;
    case "MOQ": {
      const cleaned = val.replace(/[^0-9.-]/g, "");
      const num = cleaned ? Number(cleaned) : 0;
      next.moq = isNaN(num) ? 1 : num;
      nextFd.moq = cleaned;
      break;
    }
    case "Remarks":
      next.remarks = val;
      nextFd.remarks = val;
      break;
    case "Buyer session notes":
      next.buyerSessionNotes = val;
      nextFd.buyerSessionNotes = val;
      break;
  }

  return next;
}

export function mapSelectedAttributesToPptFields(
  selectedAttributes: string[]
): PresentationFieldsConfig {
  const set = new Set(selectedAttributes);
  return {
    includeCoverSlide: true,
    includeClosingSlide: true,
    includeSku: true,
    includeCategory: true,
    includeCollection: set.has("Collection Name"),
    includeMaterial: set.has("Material"),
    includeWoodFinish: set.has("Wood Finish"),
    includeMetalFinish: set.has("Metal Finish"),
    includeDimensions: set.has("Size (CM)"),
    includeAssembly: set.has("Assembled/KD"),
    includePricing: set.has("Selling Price"),
    includeMoq: set.has("MOQ"),
    includeCbm: set.has("CBM"),
    includeContainerQty:
      set.has("Loadability (40'ft HC)") || set.has("40'ft GP") || set.has("20'ft"),
    includeStockStatus: true,
  };
}

export async function exportCatalogueWithSelectedAttributesToExcel(
  products: CatalogProductItem[],
  _selectedAttributes: string[],
  options: { deckTitle?: string; customerName?: string } = {}
): Promise<void> {
  await exportProductsToExcel(products, options);
}

