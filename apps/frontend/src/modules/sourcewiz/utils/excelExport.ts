import { axiosInstance } from "../../../services/api/axiosInstance";
import { productPrice } from "./productValues";

import { CatalogProductItem, PresentationFieldsConfig, DEFAULT_PRESENTATION_FIELDS } from "./pptxExport";

export interface ExportExcelOptions {
  deckTitle?: string;
  customerName?: string;
  includePricing?: boolean;
  paymentTerms?: string;
  fields?: Partial<PresentationFieldsConfig>;
}

function photoOfferProduct(product: CatalogProductItem, options: ExportExcelOptions) {
  const fields = { ...DEFAULT_PRESENTATION_FIELDS, ...(options.includePricing !== undefined ? {includePricing: options.includePricing} : {}), ...options.fields };
  const price = fields.includePricing ? productPrice(product) : null;
  return {
    id: fields.includeSku ? product.id : undefined,
    sku: fields.includeSku ? product.sku : undefined,
    name: product.name,
    image: product.image,
    images: product.images,
    category: fields.includeCategory ? product.category : undefined,
    subCategory: fields.includeCategory ? product.subCategory : undefined,
    collectionName: fields.includeCollection ? product.collectionName : undefined,
    color: product.color,
    material: fields.includeMaterial ? product.material : undefined,
    sizeCm: fields.includeDimensions ? product.sizeCm : undefined,
    metalFinish: fields.includeMetalFinish ? product.metalFinish : undefined,
    woodFinish: fields.includeWoodFinish ? product.woodFinish : undefined,
    cbm: fields.includeCbm ? product.cbm : undefined,
    sellingPrice: price?.amount,
    sellingPriceCurrency: price?.currency,
    fullDetails: { cbm: fields.includeCbm ? product.fullDetails?.cbm : undefined }
  };
}

async function downloadPhotoOfferExcelFromBackend(
  products: CatalogProductItem[],
  options: ExportExcelOptions = {}
): Promise<boolean> {
  const { deckTitle = "PHOTO_OFFER", customerName = "", paymentTerms = "" } = options;
  try {
    const res = await axiosInstance.post(
      "/catalogue/export-photo-offer-excel",
      {
        products: products.map(product => photoOfferProduct(product, options)),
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
    console.warn("Photo Offer export unavailable; using the local Excel writer.");
    return false;
  }
}

export async function exportProductsToExcel(
  products: CatalogProductItem[],
  options: ExportExcelOptions = {}
): Promise<void> {
  if (await downloadPhotoOfferExcelFromBackend(products, options)) return;
  const XLSX = await import("xlsx");
  const {
    deckTitle = "LII_Product_Catalogue",
    customerName = "",
  } = options;

  const fields: PresentationFieldsConfig = {
    ...DEFAULT_PRESENTATION_FIELDS,
    ...(options.includePricing !== undefined ? { includePricing: options.includePricing } : {}),
    ...(options.fields || {}),
  };

  // Transform data for Excel rows based on selected fields
  const dataRows = products.map((item, idx) => {
    const row: Record<string, string | number> = {
      "S.No.": idx + 1,
    };

    if (fields.includeSku) {
      row["SKU Code"] = item.sku || "";
    }

    row["Product Name"] = item.name;

    if (fields.includeCategory) {
      row["Category"] = item.category || "";
      row["Sub Category"] = item.subCategory || "";
    }

    if (fields.includeCollection) {
      row["Collection"] = item.collectionName || "-";
    }

    if (fields.includeMaterial) {
      row["Material"] = item.material || "-";
    }

    if (fields.includeWoodFinish) {
      row["Wood Finish"] = item.woodFinish || "";
    }

    if (fields.includeMetalFinish) {
      row["Metal Finish"] = item.metalFinish || "";
    }

    if (fields.includeDimensions) {
      row["Dimensions (L x W x H cm)"] = item.sizeCm || "-";
    }

    if (fields.includePricing) {
      row["Selling Price"] = productPrice(item)?.amount ?? "";
      row["Selling Price_Currency"] = productPrice(item)?.currency ?? "";
    }

    if (fields.includeMoq) {
      row["MOQ (Pcs)"] = item.moq ?? "";
    }

    if (fields.includeCbm) {
      row["Unit CBM (m³)"] = item.fullDetails?.cbm || (item.cbm == null ? "" : Number(Number(item.cbm).toFixed(3)));
    }

    if (fields.includeContainerQty) {
      row["40' HQ Qty (Pcs)"] = item.gp40ft ?? "";
    }

    if (fields.includeAssembly) {
      row["Assembly Type"] = item.assembledKd || "";
    }

    if (fields.includeStockStatus) {
      row["Production Status"] = item.stockStatus || "Active";
    }

    return row;
  });

  const worksheet = XLSX.utils.json_to_sheet(dataRows);

  // Set column widths based on keys
  if (dataRows.length > 0) {
    const keys = Object.keys(dataRows[0]);
    worksheet["!cols"] = keys.map((k) => {
      if (k === "S.No.") return { wch: 6 };
      if (k === "Product Name") return { wch: 32 };
      if (k.includes("Dimensions")) return { wch: 24 };
      if (k.includes("SKU")) return { wch: 18 };
      if (k.includes("Material") || k.includes("Collection")) return { wch: 22 };
      return { wch: 16 };
    });
  }

  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, "Product Catalogue");

  // Generate safe filename
  const sanitizedTitle = (customerName ? `${customerName}_` : "") + deckTitle.replace(/[^a-zA-Z0-9_-]/g, "_");
  const fileName = `${sanitizedTitle}_${new Date().toISOString().split("T")[0]}.xlsx`;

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
      return productPrice(item)?.amount != null ? String(productPrice(item)!.amount) : "";
    case "20'ft":
      return item.container20ft ?? fd.ft20 ?? fd.container20ft ?? "";
    case "Metal Finish":
      return item.metalFinish ?? fd.metalFinish ?? "";
    case "Wood Finish":
      return item.woodFinish ?? fd.woodFinish ?? "";
    case "CBM":
      return fd.cbm || (item.cbm != null ? String(item.cbm) : "");
    case "Loadability (40'ft HC)":
      return item.loadability40hc ?? fd.loadability40ftHc ?? fd.loadability40hc ?? "";
    case "40'ft GP":
      return item.gp40ft != null
        ? String(item.gp40ft)
        : fd.ft40Gp
        ? String(fd.ft40Gp)
        : "";
    case "Sampling Time":
      return item.samplingTime ?? fd.samplingTime ?? "";
    case "Production Time":
      return item.productionTime ?? fd.productionTime ?? "";
    case "MOQ":
      return item.moq != null ? String(item.moq) : fd.moq ? String(fd.moq) : "";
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
      const amount=val.trim()===''?null:Number(val);
      const currency=(item as any).sellingPriceCurrency||nextFd.sellingPriceCurrency||'';
      (next as any).sellingPrice=Number.isFinite(amount)?amount:null;
      (next as any).sellingPriceCurrency=currency;
      next.fobPriceUsd=(["USD","$"].includes(currency)&&amount!=null&&Number.isFinite(amount)?amount:null) as any;
      nextFd.sellingPriceVal=val;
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
      const number=val.trim()===''?null:Number(val);
      next.cbm=(number!=null&&Number.isFinite(number)&&number>=0?number:null) as any;
      nextFd.cbm=val;
      break;
    }
    case "Loadability (40'ft HC)":
      next.loadability40hc = val;
      nextFd.loadability40ftHc = val;
      break;
    case "40'ft GP": {
      const number=val.trim()===''?null:Number(val);
      next.gp40ft=(number!=null&&Number.isFinite(number)&&number>=0?number:null) as any;
      nextFd.gp40ft=val;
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
      const number=val.trim()===''?null:Number(val);
      next.moq=(number!=null&&Number.isFinite(number)&&number>=0?number:null) as any;
      nextFd.moq=val;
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
  selectedAttributes: string[],
  options: { deckTitle?: string; customerName?: string } = {}
): Promise<void> {
  const XLSX = await import("xlsx");
  const { deckTitle = "Product_Catalogue", customerName = "" } = options;
  const activeAttrs =
    Array.isArray(selectedAttributes) && selectedAttributes.length > 0
      ? selectedAttributes
      : DEFAULT_CATALOGUE_TABLE_ATTRIBUTES;

  const dataRows = products.map((item, idx) => {
    const primaryImg =
      typeof item.image === "string" && !item.image.startsWith("data:")
        ? item.image
        : Array.isArray(item.images)
        ? item.images.find((im) => typeof im === "string" && !im.startsWith("data:")) || ""
        : "";

    const row: Record<string, string | number> = {
      "S.No.": idx + 1,
      "Product ID": item.sku || item.id || `PROD-${idx + 1}`,
      Image: typeof primaryImg === "string" ? primaryImg : primaryImg.url,
      Category: item.category || "",
      "Sub Category": item.subCategory || "",
    };

    for (const attr of activeAttrs) {
      row[attr] = getCatalogueProductAttrValue(item, attr);
    }

    return row;
  });

  const worksheet = XLSX.utils.json_to_sheet(dataRows);
  if (dataRows.length > 0) {
    const keys = Object.keys(dataRows[0]);
    worksheet["!cols"] = keys.map((k) => {
      if (k === "S.No.") return { wch: 7 };
      if (k === "Image") return { wch: 28 };
      if (k === "Product Name" || k === "Remarks" || k === "Buyer session notes") return { wch: 28 };
      if (k === "Size (CM)" || k.includes("Loadability")) return { wch: 22 };
      return { wch: 18 };
    });
  }

  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, "Catalogue");

  const sanitizedTitle =
    (customerName ? `${customerName}_` : "") + deckTitle.replace(/[^a-zA-Z0-9_-]/g, "_");
  const fileName = `${sanitizedTitle}_${new Date().toISOString().split("T")[0]}.xlsx`;
  XLSX.writeFile(workbook, fileName);
}
