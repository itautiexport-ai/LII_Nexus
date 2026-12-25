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
          // Missing full product remains unresolved; no invented facts.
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
        // Missing full product remains unresolved; no invented facts.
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
