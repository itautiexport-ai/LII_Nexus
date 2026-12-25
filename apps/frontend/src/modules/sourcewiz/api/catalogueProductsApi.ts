import axios from "axios";
import { env } from "../../../config/env";
import { axiosInstance } from "../../../services/api/axiosInstance";
import { CatalogProductItem } from "../utils/pptxExport";

const STORAGE_PRIMARY = "lii_product_catalogue_items";
const STORAGE_SECONDARY = "lii_product_catalog_items";
const CREATED_CATALOGUES_KEY = "lii_created_catalogues";
export const CATALOGUE_PRODUCTS_UPDATED_EVENT = "lii-catalogue-products-updated";

const LEGACY_MOCK_IDS = new Set(["1", "2", "3", "4"]);
const LEGACY_MOCK_SKUS = new Set([
  "SW-LII-DT-12557",
  "SW-LII-OC-04",
  "SW-LII-AC-09",
  "SW-LII-SB-12",
]);

function stripLegacyMocks(items: CatalogProductItem[]): CatalogProductItem[] {
  const real = items.filter(
    (p) => !LEGACY_MOCK_IDS.has(String(p.id)) && !LEGACY_MOCK_SKUS.has(String(p.sku))
  );
  return real;
}

export function readCachedCatalogueProducts(
  fallback: CatalogProductItem[] = []
): CatalogProductItem[] {
  try {
    const raw =
      localStorage.getItem(STORAGE_PRIMARY) || localStorage.getItem(STORAGE_SECONDARY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length > 0) {
        const cleaned = stripLegacyMocks(parsed);
        if (cleaned.length > 0) return cleaned;
      }
    }
  } catch {
    // ignore
  }
  return fallback;
}

function syncCreatedCataloguesSummaries(allProducts: CatalogProductItem[]) {
  try {
    const raw = localStorage.getItem(CREATED_CATALOGUES_KEY);
    if (!raw) return;
    const records = JSON.parse(raw);
    if (!Array.isArray(records) || records.length === 0) return;

    const byId = new Map<string, CatalogProductItem>();
    const bySku = new Map<string, CatalogProductItem>();
    allProducts.forEach((p) => {
      byId.set(String(p.id), p);
      if (p.sku) bySku.set(String(p.sku).toLowerCase(), p);
    });

    let touched = false;
    const updatedRecords = records.map((rec: any) => {
      if (!Array.isArray(rec?.productSummaries) || rec.productSummaries.length === 0) {
        return rec;
      }
      let recChanged = false;
      const nextSummaries = rec.productSummaries.map((sum: any) => {
        const prod =
          byId.get(String(sum?.id || "")) ||
          (sum?.sku ? bySku.get(String(sum.sku).toLowerCase()) : undefined);
        if (!prod) return sum;
        recChanged = true;
        return {
          ...sum,
          id: prod.id,
          sku: prod.sku,
          name: prod.name,
          category: prod.category,
          subCategory: prod.subCategory,
          material: prod.material,
          sizeCm: prod.sizeCm || prod.dimensions,
          woodFinish: prod.woodFinish,
          cbm: prod.cbm,
          fobPriceUsd: prod.fobPriceUsd,
          image: prod.images?.[0] || prod.image || sum.image,
        };
      });
      if (!recChanged) return rec;
      touched = true;
      return { ...rec, productSummaries: nextSummaries, updatedAt: new Date().toISOString() };
    });

    if (touched) {
      localStorage.setItem(CREATED_CATALOGUES_KEY, JSON.stringify(updatedRecords));
    }
  } catch {
    // ignore
  }
}

export function writeLocalCatalogueProducts(
  allProducts: CatalogProductItem[],
  notify = true
) {
  try {
    const json = JSON.stringify(allProducts);
    localStorage.setItem(STORAGE_PRIMARY, json);
    localStorage.setItem(STORAGE_SECONDARY, json);
    syncCreatedCataloguesSummaries(allProducts);
  } catch {
    // Ignore localStorage QuotaExceededError (e.g. large base64 images) so DB fetch never fails
  }
  if (notify) {
    window.dispatchEvent(new Event(CATALOGUE_PRODUCTS_UPDATED_EVENT));
  }
}

export async function fetchCatalogueProductsFromDb(
  fallbackDefaults: CatalogProductItem[] = []
): Promise<CatalogProductItem[]> {
  const localCached = readCachedCatalogueProducts(fallbackDefaults);
  try {
    const res = await axios.get(`${env.apiBaseUrl}/catalogue/products`);
    const dbItems: CatalogProductItem[] = Array.isArray(res.data?.data)
      ? res.data.data
      : [];
    if (dbItems.length > 0) {
      const cleaned = stripLegacyMocks(dbItems);
      const list = cleaned.length > 0 ? cleaned : dbItems;
      writeLocalCatalogueProducts(list, false);
      return list;
    }

    // First-time migration: seed existing local products into MySQL so DB is authoritative
    if (localCached.length > 0) {
      await axiosInstance
        .post("/catalogue/products/sync", { products: localCached })
        .catch(() => null);
      writeLocalCatalogueProducts(localCached, false);
      return localCached;
    }
  } catch {
    // Fallback to local cache if offline
  }
  return localCached;
}

export async function persistCatalogueProductsEverywhere(
  allProducts: CatalogProductItem[],
  changedSubset?: CatalogProductItem[]
): Promise<void> {
  writeLocalCatalogueProducts(allProducts);
  const toSync =
    changedSubset && changedSubset.length > 0 ? changedSubset : allProducts;
  if (toSync.length > 0) {
    try {
      await axiosInstance.post("/catalogue/products/sync", { products: toSync });
    } catch (err) {
      console.warn("Background MySQL sync for catalogue products deferred:", err);
    }
  }
}

export async function deleteCatalogueProductsEverywhere(
  deletedIds: string[],
  remainingProducts: CatalogProductItem[]
): Promise<void> {
  writeLocalCatalogueProducts(remainingProducts);
  if (deletedIds.length > 0) {
    try {
      await axiosInstance.post("/catalogue/products/delete", { ids: deletedIds });
    } catch (err) {
      console.warn("Background MySQL delete for catalogue products deferred:", err);
    }
  }
}
