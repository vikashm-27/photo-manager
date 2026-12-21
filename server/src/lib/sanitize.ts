const SAFE_FILENAME_RE = /^[A-Za-z0-9._ -]+$/;
const MAX_FILENAME_LEN = 255;

/**
 * Strips any directory prefixes and validates against a strict filename allowlist.
 * Returns the cleaned basename or null if unsafe.
 */
export function sanitizeFilename(rawName: string): string | null {
  if (!rawName || typeof rawName !== "string") return null;
  if (/[\x00-\x1f\x7f]/.test(rawName)) return null;
  if (rawName.includes("/") || rawName.includes("\\") || rawName.includes("..")) {
    return null;
  }
  const base = rawName.trim();
  if (
    !base ||
    base.length > MAX_FILENAME_LEN ||
    base === "." ||
    !SAFE_FILENAME_RE.test(base)
  ) {
    return null;
  }
  return base;
}

/**
 * Strips CR/LF and ASCII control characters from untrusted strings before logging
 * or placing into headers.
 */
export function sanitizeLog(value: unknown): string {
  return String(value ?? "").replace(/[\r\n\x00-\x1f\x7f]/g, " ").trim();
}

/**
 * Validates actual file magic bytes (JPEG, PNG, WebP) instead of trusting MIME headers.
 */
export function validateImageMagicBytes(
  buf: Buffer
): "image/jpeg" | "image/png" | "image/webp" | null {
  if (buf.length < 12) return null;
  // JPEG: FF D8 FF
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) {
    return "image/jpeg";
  }
  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buf[0] === 0x89 &&
    buf[1] === 0x50 &&
    buf[2] === 0x4e &&
    buf[3] === 0x47 &&
    buf[4] === 0x0d &&
    buf[5] === 0x0a &&
    buf[6] === 0x1a &&
    buf[7] === 0x0a
  ) {
    return "image/png";
  }
  // WebP: RIFF....WEBP
  if (
    buf.subarray(0, 4).toString("ascii") === "RIFF" &&
    buf.subarray(8, 12).toString("ascii") === "WEBP"
  ) {
    return "image/webp";
  }
  return null;
}
