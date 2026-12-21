/**
 * Security verification script:
 * 1. Unauthenticated /api/admin/events -> 401
 * 2. Rapid failed gallery PIN attempts -> 429 Too Many Requests
 * 3. Cross-event token isolation -> 401 / 403
 * 4. Cross-origin state-changing POST from unlisted Origin -> 403
 * 5. Filename sanitizer + magic-byte validation unit assertions
 *
 * Usage: npx tsx scripts/security-check.ts [API_BASE] [CDN_BASE]
 */
import "dotenv/config";
import { signGalleryToken } from "../src/lib/auth";
import { sanitizeFilename, validateImageMagicBytes } from "../src/lib/sanitize";

const API_BASE = process.argv[2] || "http://localhost:5000/api";
const CDN_BASE = process.argv[3] || "";

async function run() {
  console.log(`Running security checks against ${API_BASE}...`);

  // Unit checks: Filename sanitization
  const unsafeNames = ["test & calc.jpg", "../evil.jpg", "dir/sub.jpg", "bad%OS%.jpg", "a\nb.jpg"];
  for (const name of unsafeNames) {
    if (sanitizeFilename(name) !== null) {
      throw new Error(`Expected sanitizeFilename(${JSON.stringify(name)}) to return null`);
    }
  }
  if (sanitizeFilename("IMG_0012-Edit 2.jpg") !== "IMG_0012-Edit 2.jpg") {
    throw new Error("Expected safe filename to pass");
  }
  console.log("[PASS] 0a. Unsafe filenames rejected by allowlist");

  // Unit checks: Magic-byte validation
  const fakeJpg = Buffer.from("<html>not an image</html>");
  if (validateImageMagicBytes(fakeJpg) !== null) {
    throw new Error("Expected non-image bytes to fail magic-byte validation");
  }
  const realJpg = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 0, 0, 0, 0, 0, 0, 0]);
  if (validateImageMagicBytes(realJpg) !== "image/jpeg") {
    throw new Error("Expected valid JPEG magic bytes to pass");
  }
  console.log("[PASS] 0b. Magic-byte image validation rejected fake bytes");

  // 1. Unauthenticated admin request -> 401
  const adminRes = await fetch(`${API_BASE}/admin/events`);
  if (adminRes.status !== 401) {
    throw new Error(`Expected 401 on unauthenticated /admin/events, got ${adminRes.status}`);
  }
  console.log("[PASS] 1. Unauthenticated /api/admin/events returned 401");

  // 2. Rapid failed PIN attempts -> 429
  const testSlug = "security-test-nonexistent";
  let got429 = false;
  for (let i = 0; i < 12; i++) {
    const r = await fetch(`${API_BASE}/gallery/${testSlug}/verify`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ password: "wrong-password" }),
    });
    if (r.status === 429) {
      got429 = true;
      break;
    }
  }
  if (!got429) {
    throw new Error("Expected 429 Too Many Requests after rapid failed PIN attempts");
  }
  console.log("[PASS] 2. Rapid failed PIN attempts triggered 429 Too Many Requests");

  // 3. Cross-event token isolation
  const tokenEventA = await signGalleryToken({
    studioId: "00000000-0000-0000-0000-000000000001",
    eventId: "00000000-0000-0000-0000-00000000000a",
    slug: "event-a",
  });

  if (CDN_BASE) {
    const cdnRes = await fetch(
      `${CDN_BASE}/studios/00000000-0000-0000-0000-000000000001/events/00000000-0000-0000-0000-00000000000b/thumbs/test.webp`,
      { headers: { Cookie: `gallery_session=${tokenEventA}` } }
    );
    if (cdnRes.status !== 403) {
      throw new Error(`Expected 403 on cross-event CDN request, got ${cdnRes.status}`);
    }
    console.log("[PASS] 3. Cross-event CDN request returned 403 Forbidden");
  } else {
    const apiCrossRes = await fetch(`${API_BASE}/gallery/event-b/meta`, {
      headers: { Cookie: `gallery_session=${tokenEventA}` },
    });
    if (apiCrossRes.status !== 401 && apiCrossRes.status !== 403) {
      throw new Error(`Expected 401/403 on cross-event gallery request, got ${apiCrossRes.status}`);
    }
    console.log(`[PASS] 3. Cross-event gallery request rejected (${apiCrossRes.status})`);
  }

  // 4. Cross-origin state-changing POST -> 403
  const evilPost = await fetch(`${API_BASE}/auth/login`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Origin: "https://evil-attacker.example.com",
    },
    body: JSON.stringify({ email: "a@b.com", password: "test" }),
  });
  if (evilPost.status !== 403) {
    throw new Error(`Expected 403 on cross-origin POST, got ${evilPost.status}`);
  }
  console.log("[PASS] 4. Cross-origin POST from unlisted Origin returned 403");

  console.log("All security checks passed.");
}

run().catch((err) => {
  console.error("Security check failed:", err.message);
  process.exit(1);
});
