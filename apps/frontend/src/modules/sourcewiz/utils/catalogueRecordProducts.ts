import type { CatalogProductItem } from "./pptxExport";

export interface CatalogueProductSummaryLike {
  id: string;
  sku?: string;
  name?: string;
  category?: string;
  subCategory?: string;
  material?: string;
  sizeCm?: string;
  woodFinish?: string;
  cbm?: number;
  fobPriceUsd?: number;
  image?: string;
}

export interface CatalogueRecordProductsLike {
  productCount?: number;
  productIds?: string[];
  productSummaries?: CatalogueProductSummaryLike[];
}

export interface ResolvedCatalogueProductsResult {
  products: CatalogProductItem[];
  missingProductIds: string[];
  displayCount: number;
}

function summaryToCatalogProduct(sum: CatalogueProductSummaryLike): CatalogProductItem {
  return {
    id: sum.id,
    sku: sum.sku || sum.id,
    name: sum.name || "Product",
    category: sum.category || "Furniture",
    subCategory: sum.subCategory,
    material: sum.material,
    sizeCm: sum.sizeCm,
    woodFinish: sum.woodFinish,
    cbm: sum.cbm || 0,
    fobPriceUsd: sum.fobPriceUsd || 0,
    moq: 1,
    image: sum.image,
  };
}

/**
 * Pure, side-effect-free product resolution for a catalogue record.
 * Safe to call during render even when `/catalogue/records` resolves before
 * `/catalogue/products` (allProducts = []) or when some product IDs are missing.
 * NEVER triggers React state updates or toasts.
 */
export function resolveCatalogueProductsPure(
  rec: CatalogueRecordProductsLike,
  allProducts: CatalogProductItem[]
): ResolvedCatalogueProductsResult {
  const byId = new Map<string, CatalogProductItem>();
  if (Array.isArray(allProducts)) {
    allProducts.forEach((p) => {
      if (p && p.id !== undefined && p.id !== null) {
        byId.set(String(p.id), p);
      }
    });
  }

  const summaries = Array.isArray(rec.productSummaries) ? rec.productSummaries : [];
  const summaryById = new Map<string, CatalogueProductSummaryLike>();
  summaries.forEach((s) => {
    if (s && s.id !== undefined && s.id !== null) {
      summaryById.set(String(s.id), s);
    }
  });

  const resolved: CatalogProductItem[] = [];
  const missingProductIds: string[] = [];

  if (Array.isArray(rec.productIds) && rec.productIds.length > 0) {
    rec.productIds.forEach((rawId) => {
      const pid = String(rawId);
      const full = byId.get(pid);
      if (full) {
        resolved.push(full);
      } else {
        missingProductIds.push(pid);
        const sum = summaryById.get(pid);
        if (sum) {
          resolved.push(summaryToCatalogProduct(sum));
        }
      }
    });
  } else if (summaries.length > 0) {
    summaries.forEach((sum) => {
      const pid = String(sum.id);
      const full = byId.get(pid);
      if (full) {
        resolved.push(full);
      } else {
        missingProductIds.push(pid);
        resolved.push(summaryToCatalogProduct(sum));
      }
    });
  }

  const explicitIdsCount = Array.isArray(rec.productIds) ? rec.productIds.length : 0;
  const displayCount =
    resolved.length || rec.productCount || explicitIdsCount || summaries.length || 0;

  return {
    products: resolved,
    missingProductIds,
    displayCount,
  };
}

/**
 * Pure display count helper for table rows during render.
 */
export function getCatalogueDisplayProductCount(
  rec: CatalogueRecordProductsLike,
  allProducts: CatalogProductItem[]
): number {
  return resolveCatalogueProductsPure(rec, allProducts).displayCount;
}
