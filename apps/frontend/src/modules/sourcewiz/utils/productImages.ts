import { getAssetUrl } from "../../../shared/utils/urlHelper";

// Older imported products may use strings; server products use image objects.
export function getProductImageUrls(product: { image?: string; images?: Array<string | { url: string; previewUrl?: string }> }): string[] {
  const images = (product.images || []).map(image => typeof image === "string" ? image : image.url || image.previewUrl || "");
  return [...new Set([product.image || "", ...images].filter(Boolean).map(getAssetUrl))];
}

export function getProductCardImageUrl(product: { image?: string; images?: Array<string | { url: string; previewUrl?: string; isMain?: boolean }> }): string {
  const main = product.images?.find(image => typeof image !== "string" && (image.isMain || image.url === product.image));
  if (main && typeof main !== "string") return getAssetUrl(main.previewUrl || main.url);
  return getProductImageUrls(product)[0] || "";
}
