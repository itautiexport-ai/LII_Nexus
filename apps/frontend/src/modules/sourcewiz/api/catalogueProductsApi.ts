import { useAuthStore } from "../../auth/hooks/useAuthStore";
import { makeImagePreview } from "../utils/imagePreview";
import { axiosInstance } from "../../../services/api/axiosInstance";
import { getAssetUrl } from "../../../shared/utils/urlHelper";
import type { CatalogProductItem } from "../utils/pptxExport";

export interface CatalogueImage {
  id: string;
  label: string;
  url: string;
  previewUrl: string;
  isMain?: boolean;
}
export type StoredCatalogueProduct = CatalogProductItem & {
  images?: CatalogueImage[];
  fullDetails?: Record<string, any>;
  createdBy?: string;
  version?: number;
  [key: string]: any;
};
function resolveImages(product: StoredCatalogueProduct): StoredCatalogueProduct {
  return { ...product, image: getAssetUrl(product.image), images: product.images?.map((img, index) => {
    const image = typeof img === "string" ? { id: `image-${index}`, label: "", url: img, previewUrl: img } : img;
    return { ...image, id: image.id || `image-${index}`, label: image.label || "",
      url: getAssetUrl(image.url), previewUrl: getAssetUrl(image.previewUrl || image.url) };
  }) };
}

function storageImageUrl(value: string): string {
  const prefix = getAssetUrl("/uploads/");
  return value?.startsWith(prefix) ? `/uploads/${value.slice(prefix.length)}` : value;
}
function storageProduct(product: any) {
  return { ...product, image: storageImageUrl(product.image || ""),
    images: (product.images || []).map((img: CatalogueImage) => ({
      ...img, url: storageImageUrl(img.url), previewUrl: storageImageUrl(img.previewUrl || img.url),
    })) };
}

let inFlight: { token: string | null; promise: Promise<StoredCatalogueProduct[]> } | null = null;
function changed() { inFlight = null; window.dispatchEvent(new Event("lii-catalogue-products-updated")); }

export const catalogueProductsApi = {
  async list(): Promise<StoredCatalogueProduct[]> {
    const token = useAuthStore.getState().accessToken;
    if (inFlight?.token === token) return inFlight.promise;
    const promise = axiosInstance.get("/catalogue/products").then(res => res.data.data.map(resolveImages));
    const entry = { token, promise }; inFlight = entry;
    const clear = () => { if (inFlight === entry) inFlight = null; };
    promise.then(clear, clear);
    return promise;
  },
  async get(id: string): Promise<StoredCatalogueProduct> {
    return resolveImages((await axiosInstance.get(`/catalogue/products/${encodeURIComponent(id)}`)).data.data);
  },
  async save(product: any, id?: string): Promise<StoredCatalogueProduct> {
    const res = id
      ? await axiosInstance.put(`/catalogue/products/${encodeURIComponent(id)}`, storageProduct(product))
      : await axiosInstance.post("/catalogue/products", storageProduct(product));
    changed();
    return resolveImages(res.data.data);
  },
  async upload(file: Blob, name = "catalogue-image"): Promise<string> {
    const body = new FormData();
    body.append("file", file, name);
    const res = await axiosInstance.post("/catalogue/images", body);
    return res.data.data.url;
  },
  async uploadWithPreview(file: Blob, name: string): Promise<{ url: string; previewUrl: string }> {
    const url = await this.upload(file, name);
    const preview = await makeImagePreview(file);
    if (!preview) return { url, previewUrl: url };
    try { return { url, previewUrl: await this.upload(preview, "preview.webp") }; }
    catch { return { url, previewUrl: url }; }
  },
  async remove(ids: string[]): Promise<void> {
    await axiosInstance.post("/catalogue/products/bulk-delete", { ids });
    changed();
  },
  async importLegacy(legacyId: string, product: any): Promise<{ alreadyImported: boolean; product: StoredCatalogueProduct }> {
    const result = (await axiosInstance.post("/catalogue/products/import", { legacyId, product: storageProduct(product) })).data.data;
    changed(); return result;
  },
};

export function catalogueError(error: any): string {
  return error?.response?.data?.error?.message || error?.response?.data?.message || error?.message || "Catalogue request failed. Please retry.";
}

// In-memory render snapshot only; MySQL remains authoritative. Never use browser storage.
export const CATALOGUE_PRODUCTS_UPDATED_EVENT = "lii-catalogue-products-updated";
let currentProducts: StoredCatalogueProduct[] = [];
export function readCachedCatalogueProducts(_fallback: CatalogProductItem[] = []): StoredCatalogueProduct[] { return currentProducts; }
export async function fetchCatalogueProductsFromDb(_fallback: CatalogProductItem[] = []) {
 currentProducts=await catalogueProductsApi.list();return currentProducts;
}
export async function persistCatalogueProductsEverywhere(_all: CatalogProductItem[], changed: CatalogProductItem[] = _all) {
 for(const product of changed){
  const images=(product.images||[]).map((image:any,index:number)=>typeof image==='string'?{id:`image-${index}`,label:'',url:image,previewUrl:image}:image);
  await catalogueProductsApi.save({...product,images},product.id);
 }
 await fetchCatalogueProductsFromDb();window.dispatchEvent(new Event(CATALOGUE_PRODUCTS_UPDATED_EVENT));
 return currentProducts;
}
export async function deleteCatalogueProductsEverywhere(ids:string[],_remaining?:CatalogProductItem[]) {
 await catalogueProductsApi.remove(ids);await fetchCatalogueProductsFromDb();window.dispatchEvent(new Event(CATALOGUE_PRODUCTS_UPDATED_EVENT));
}
