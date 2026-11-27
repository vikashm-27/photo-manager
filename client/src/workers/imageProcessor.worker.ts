import { encode } from "blurhash";

const ALLOWED_EXT = /\.(jpe?g|png|webp|heic|heif)$/i;
const RAW_EXT = /\.(cr2|cr3|nef|arw|dng|raf|orf|rw2|sr2|pef)$/i;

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

async function extractEmbeddedJpegFromRaw(file: File): Promise<Blob> {
  const buffer = await file.arrayBuffer();
  const buf = new Uint8Array(buffer);

  let largest: { start: number; end: number; len: number } | null = null;
  let maxLen = 0;
  let idx = 0;

  // Scan buffer using fast native indexOf to find the largest embedded preview JPEG
  while ((idx = buf.indexOf(0xFF, idx)) !== -1 && idx < buf.length - 4) {
    if (buf[idx + 1] === 0xD8 && buf[idx + 2] === 0xFF) {
      const m = buf[idx + 3];
      // Verify valid JPEG marker (APP0-APP15, DQT, SOF0, SOF2)
      if ((m >= 0xE0 && m <= 0xEF) || m === 0xDB || m === 0xC0 || m === 0xC2) {
        let eoi = idx + 1024;
        while ((eoi = buf.indexOf(0xFF, eoi)) !== -1 && eoi < buf.length - 1) {
          if (buf[eoi + 1] === 0xD9) {
            const len = eoi + 2 - idx;
            // Camera preview JPEGs are typically > 30KB
            if (len > maxLen && len > 30000) {
              maxLen = len;
              largest = { start: idx, end: eoi + 2, len };
            }
            idx = eoi + 1;
            break;
          }
          eoi++;
        }
      }
    }
    idx++;
  }

  if (!largest) {
    throw new Error(`Could not find embedded preview in RAW file: ${file.name}`);
  }

  const jpegBytes = buf.subarray(largest.start, largest.end);
  return new Blob([jpegBytes], { type: "image/jpeg" });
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

  let sourceBlob: Blob | File = file;

  if (RAW_EXT.test(file.name)) {
    try {
      sourceBlob = await extractEmbeddedJpegFromRaw(file);
    } catch (err) {
      const msg: WorkerFailure = {
        id,
        ok: false,
        error: err instanceof Error ? err.message : `Failed to parse RAW file (${file.name})`,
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
    bitmap = await createImageBitmap(sourceBlob, {
      imageOrientation: "from-image",
    });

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
