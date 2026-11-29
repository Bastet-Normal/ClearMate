import type { ImageAttachment } from "@/types";

export const IMAGE_TYPES = new Set(["image/jpeg", "image/png", "image/gif", "image/webp"]);

export async function openImage(file: File): Promise<ImageAttachment> {
  if (!IMAGE_TYPES.has(file.type) || file.size > 4 * 1024 * 1024) throw new Error("请选择不超过 4 MB 的 JPG、PNG、GIF 或 WebP 图片。");
  const base64 = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
  const image = new window.Image();
  image.src = base64;
  await image.decode();
  const { naturalWidth: width, naturalHeight: height } = image;
  if (!width || !height || width * height > 24_000_000) throw new Error("图片尺寸太大，可以截取相关部分再上传。");
  return { id: crypto.randomUUID(), fileName: file.name.slice(0, 255), base64, mimeType: file.type, ocrText: "",
    ocrStatus: "loading", sizeKb: Math.round(file.size / 1024), width, height };
}
