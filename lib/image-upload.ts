import { MAX_IMAGE } from "./contracts";

export const IMAGE_INPUT_TYPES = "image/jpeg,image/png,image/webp,image/heic,image/heif,.jpg,.jpeg,.jfif,.png,.webp,.heic,.heif";

const MAX_SOURCE_BYTES = 25_000_000;
const TARGET_BYTES = 800_000;
const MAX_DIMENSION = 1600;
const JPEG = "image/jpeg";
const imageExtension = /\.(jpe?g|jfif|png|webp|heic|heif)$/i;
const heicExtension = /\.hei[cf]$/i;
const heicType = /^image\/hei[cf](?:-sequence)?$/i;

export function isUploadImage(file: File) {
  return imageExtension.test(file.name) || file.type.startsWith("image/");
}

async function canvasJpeg(file: File, isHeic: boolean): Promise<Blob> {
  const url = URL.createObjectURL(file);
  const canvas = document.createElement("canvas");
  try {
    const image = new Image();
    image.src = url;
    try {
      await image.decode();
    } catch {
      throw new Error(isHeic
        ? "This browser could not open the HEIC image. Export it as JPEG and try again."
        : "This image could not be opened. Choose a valid JPEG, PNG, or WebP image.");
    }

    const context = canvas.getContext("2d");
    if (!context) throw new Error("Image compression is unavailable in this browser.");
    let scale = Math.min(1, MAX_DIMENSION / Math.max(image.naturalWidth, image.naturalHeight));
    // Lower quality first so small text stays readable at the original output resolution.
    for (let attempt = 0; attempt < 4; attempt++, scale *= 0.8) {
      canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
      canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
      context.fillStyle = "white";
      context.fillRect(0, 0, canvas.width, canvas.height);
      context.drawImage(image, 0, 0, canvas.width, canvas.height);
      for (const quality of [0.88, 0.76, 0.64]) {
        const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, JPEG, quality));
        if (!blob || blob.type !== JPEG) throw new Error("This browser could not encode the image as JPEG.");
        if (blob.size > 0 && blob.size <= TARGET_BYTES) return blob;
      }
    }
    throw new Error("This image could not be compressed below 850 KB.");
  } finally {
    canvas.width = canvas.height = 0;
    URL.revokeObjectURL(url);
  }
}

export async function compressImageUpload(file: File): Promise<File> {
  if (!isUploadImage(file) || !file.size) throw new Error("Choose a valid image file.");
  if (file.size > MAX_SOURCE_BYTES) throw new Error("Choose an image under 25 MB before compression.");

  const isHeic = heicExtension.test(file.name) || heicType.test(file.type);
  const input = /\.jfif$/i.test(file.name) || file.type === "image/jfif"
    ? new File([file], file.name, { type: JPEG, lastModified: file.lastModified })
    : file;
  let encoded: Blob | undefined;
  if (!isHeic) {
    try {
      const { default: compress } = await import("browser-image-compression");
      const result = await compress(input, {
        fileType: JPEG,
        initialQuality: 0.88,
        maxSizeMB: TARGET_BYTES / (1024 * 1024),
        maxWidthOrHeight: MAX_DIMENSION,
        alwaysKeepResolution: true,
        useWebWorker: false,
        preserveExif: false,
      });
      if (result.type === JPEG && result.size > 0 && result.size <= MAX_IMAGE) encoded = result;
    } catch {
      // The native decoder also handles images whose MIME type is missing or mislabeled.
    }
  }
  encoded ??= await canvasJpeg(input, isHeic);
  const stem = file.name.replace(/\.[^.]+$/, "") || "image";
  return new File([encoded], `${stem}.jpg`, { type: JPEG, lastModified: file.lastModified });
}
