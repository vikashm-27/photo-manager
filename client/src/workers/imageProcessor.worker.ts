import { encode } from "blurhash";
import { heicTo } from "heic-to/next";

const ALLOWED_EXT = /\.(jpe?g|png|webp|avif|bmp|gif|heic|heif)$/i;
const SAFE_FILENAME_RE = /^[A-Za-z0-9._ -]+$/;
const HEIC_EXT = /\.(heic|heif)$/i;
const RAW_EXT = /\.(cr2|cr3|nef|arw|dng|raf|orf)$/i;
const MAX_FILE_SIZE_BYTES = 60 * 1024 * 1024;

export interface WorkerRequest {
  id: string;
  file: File;
}

export interface WorkerSuccess {
  id: string;
  ok: true;
  thumbBuffer: ArrayBuffer;
  previewBuffer: ArrayBuffer;
  contentType: "image/webp" | "image/jpeg";
  width: number;
  height: number;
  blurhash: string;
}

export interface WorkerFailure {
  id: string;
  ok: false;
  error: string;
}

async function encodeCanvas(
  canvas: OffscreenCanvas,
  preferredType: "image/webp" | "image/jpeg",
  quality: number
): Promise<{ blob: Blob; contentType: "image/webp" | "image/jpeg" }> {
  try {
    const blob = await canvas.convertToBlob({ type: preferredType, quality });
    if (blob.type === "image/webp" || preferredType === "image/jpeg") {
      return { blob, contentType: preferredType };
    }
  } catch {
    // Fallback to JPEG if WebP encoding is unsupported
  }
  const fallbackBlob = await canvas.convertToBlob({
    type: "image/jpeg",
    quality: Math.min(quality + 0.04, 0.92),
  });
  return { blob: fallbackBlob, contentType: "image/jpeg" };
}

function resizeDimensions(
  srcWidth: number,
  srcHeight: number,
  maxWidth: number
): { width: number; height: number } {
  if (srcWidth <= maxWidth) {
    return { width: srcWidth, height: srcHeight };
  }
  const ratio = maxWidth / srcWidth;
  return {
    width: maxWidth,
    height: Math.max(1, Math.round(srcHeight * ratio)),
  };
}

self.onmessage = async (event: MessageEvent<WorkerRequest>) => {
  const { id, file } = event.data;
  const baseName = file.name.trim();

  if (
    !baseName ||
    baseName.length > 255 ||
    baseName.includes("/") ||
    baseName.includes("\\") ||
    baseName.includes("..") ||
    !SAFE_FILENAME_RE.test(baseName)
  ) {
    const msg: WorkerFailure = {
      id,
      ok: false,
      error: "Unsafe filename — only letters, numbers, dots, spaces, underscores, and hyphens are allowed.",
    };
    self.postMessage(msg);
    return;
  }

  if (file.size > MAX_FILE_SIZE_BYTES) {
    const msg: WorkerFailure = {
      id,
      ok: false,
      error: `File too large (${(file.size / (1024 * 1024)).toFixed(1)} MB): ${file.name}. Maximum supported size is 60 MB.`,
    };
    self.postMessage(msg);
    return;
  }

  if (RAW_EXT.test(file.name)) {
    const msg: WorkerFailure = {
      id,
      ok: false,
      error: "Camera RAW files are not supported—please export JPEGs for proofing.",
    };
    self.postMessage(msg);
    return;
  }

  if (!ALLOWED_EXT.test(file.name)) {
    const msg: WorkerFailure = {
      id,
      ok: false,
      error: `Unsupported file format: ${file.name}`,
    };
    self.postMessage(msg);
    return;
  }

  let sourceBlob: Blob | File = file;

  if (HEIC_EXT.test(file.name)) {
    try {
      sourceBlob = await heicTo({
        blob: file,
        type: "image/jpeg",
        quality: 0.92,
      });
    } catch (err) {
      const msg: WorkerFailure = {
        id,
        ok: false,
        error: err instanceof Error ? err.message : `Failed to convert HEIC file (${file.name})`,
      };
      self.postMessage(msg);
      return;
    }
  } else if (!ALLOWED_EXT.test(file.name)) {
    const msg: WorkerFailure = {
      id,
      ok: false,
      error: `Unsupported file format: ${file.name}. Supported: JPG, PNG, WebP, or Camera RAW (CR2, CR3, ARW, NEF, DNG).`,
    };
    self.postMessage(msg);
    return;
  }

  let bitmap: ImageBitmap | null = null;
  try {
    try {
      bitmap = await createImageBitmap(sourceBlob, {
        imageOrientation: "from-image",
      });
    } catch {
      throw new Error(`Unreadable or corrupt image file: ${file.name}`);
    }

    const srcWidth = bitmap.width;
    const srcHeight = bitmap.height;

    // 1. Preview (2560px max width)
    const previewDims = resizeDimensions(srcWidth, srcHeight, 2560);
    const previewCanvas = new OffscreenCanvas(previewDims.width, previewDims.height);
    const previewCtx = previewCanvas.getContext("2d");
    if (!previewCtx) throw new Error("Failed to acquire 2D canvas context");
    previewCtx.drawImage(bitmap, 0, 0, previewDims.width, previewDims.height);

    const previewEncoded = await encodeCanvas(previewCanvas, "image/webp", 0.86);

    // 2. Thumbnail (400px max width)
    const thumbDims = resizeDimensions(srcWidth, srcHeight, 400);
    const thumbCanvas = new OffscreenCanvas(thumbDims.width, thumbDims.height);
    const thumbCtx = thumbCanvas.getContext("2d");
    if (!thumbCtx) throw new Error("Failed to acquire thumbnail context");
    thumbCtx.drawImage(bitmap, 0, 0, thumbDims.width, thumbDims.height);

    const thumbEncoded = await encodeCanvas(
      thumbCanvas,
      previewEncoded.contentType,
      0.78
    );

    // 3. BlurHash (32x32)
    const hashSize = 32;
    const hashCanvas = new OffscreenCanvas(hashSize, hashSize);
    const hashCtx = hashCanvas.getContext("2d");
    if (!hashCtx) throw new Error("Failed to acquire blurhash context");
    hashCtx.drawImage(thumbCanvas, 0, 0, hashSize, hashSize);
    const imageData = hashCtx.getImageData(0, 0, hashSize, hashSize);
    const blurhash = encode(imageData.data, hashSize, hashSize, 4, 3);

    const [thumbBuffer, previewBuffer] = await Promise.all([
      thumbEncoded.blob.arrayBuffer(),
      previewEncoded.blob.arrayBuffer(),
    ]);

    const response: WorkerSuccess = {
      id,
      ok: true,
      thumbBuffer,
      previewBuffer,
      contentType: previewEncoded.contentType,
      width: previewDims.width,
      height: previewDims.height,
      blurhash,
    };

    self.postMessage(response, { transfer: [thumbBuffer, previewBuffer] });
  } catch (err) {
    const msg: WorkerFailure = {
      id,
      ok: false,
      error: err instanceof Error ? err.message : "Failed to process image",
    };
    self.postMessage(msg);
  } finally {
    if (bitmap) {
      bitmap.close();
    }
  }
};
