// Derivatives only: the original Blob and original upload URL are never replaced.
export async function makeImagePreview(file: Blob): Promise<Blob | null> {
  if (!file.type.startsWith("image/") || file.size < 100_000 || typeof createImageBitmap === "undefined") return null;
  let bitmap: ImageBitmap | undefined;
  try {
    bitmap = await createImageBitmap(file);
    const ratio = Math.min(1, 480 / Math.max(bitmap.width, bitmap.height));
    if (ratio === 1) return null;
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(bitmap.width * ratio));
    canvas.height = Math.max(1, Math.round(bitmap.height * ratio));
    const context = canvas.getContext("2d");
    if (!context) return null;
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    const preview = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, "image/webp", 0.8));
    return preview?.type === "image/webp" && preview.size < file.size ? preview : null;
  } catch { return null; }
  finally { bitmap?.close(); }
}
