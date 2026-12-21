import fs from "node:fs";
import path from "node:path";
import { Pool } from "pg";
import { chromium } from "playwright";

export interface UploadStressResult {
  eventId: string;
  slug: string;
  pin: string;
  baselineStorageBytes: number;
  afterStorageBytes: number;
  deltaStorageBytes: number;
  originalBytesTotal: number;
  acceptedCount: number;
  durationSec: number;
  photosPerMinute: number;
  peakHeapMb: number;
  heapSamplesMb: number[];
  duplicateSkipPassed: boolean;
  errors: string[];
}

export async function runUploadStress(config: {
  appUrl: string;
  apiUrl: string;
  adminEmail: string;
  adminPassword: string;
  photosDir: string;
  eventName: string;
}): Promise<UploadStressResult> {
  const errors: string[] = [];
  const pin = "stress2026";
  const allFiles = fs
    .readdirSync(config.photosDir)
    .map((f) => path.join(config.photosDir, f))
    .filter((f) => fs.statSync(f).isFile());

  const validImageFiles = allFiles.filter((f) =>
    /\.(jpe?g|png|webp|avif|bmp|gif|heic|heif)$/i.test(f) &&
    !path.basename(f).startsWith("._") &&
    !path.basename(f).startsWith(".")
  );

  const originalBytesTotal = validImageFiles.reduce(
    (sum, f) => sum + fs.statSync(f).size,
    0
  );

  // 1. Login via API to get baseline storage & create event
  const loginRes = await fetch(`${config.apiUrl}/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      email: config.adminEmail,
      password: config.adminPassword,
    }),
  });
  if (!loginRes.ok) {
    throw new Error(`Admin login failed (${loginRes.status})`);
  }
  const adminCookie = (loginRes.headers.get("set-cookie") || "").split(";")[0];

  const pool = new Pool({ connectionString: process.env.DATABASE_URL });
  const qBefore = await pool.query<{ storage_used_bytes: string }>(
    "SELECT storage_used_bytes FROM studios LIMIT 1"
  );
  const baselineStorageBytes = Number(qBefore.rows[0]?.storage_used_bytes ?? 0);

  const createRes = await fetch(`${config.apiUrl}/admin/events`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Cookie: adminCookie },
    body: JSON.stringify({
      name: config.eventName,
      clientName: "Stress Test Runner",
      password: pin,
      selectionLimit: 500,
    }),
  });
  if (!createRes.ok) {
    throw new Error(`Create event failed (${createRes.status})`);
  }
  const { event } = (await createRes.json()) as {
    event: { id: string; slug: string };
  };

  // 2. Launch Playwright & monitor Chrome JS heap
  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext();
  const page = await context.newPage();
  const cdp = await context.newCDPSession(page);
  await cdp.send("Performance.enable");

  const heapSamplesMb: number[] = [];
  let peakHeapMb = 0;

  page.on("pageerror", (err) => errors.push(`PageError: ${err.message}`));

  // Login in UI
  await page.goto(`${config.appUrl}/login`, { waitUntil: "networkidle" });
  await page.fill('input[type="email"]', config.adminEmail);
  await page.fill('input[type="password"]', config.adminPassword);
  await page.click('button[type="submit"]');
  await page.waitForURL("**/admin**", { timeout: 15000 });

  await page.goto(`${config.appUrl}/admin/events/${event.id}`, {
    waitUntil: "networkidle",
  });

  const startMs = Date.now();
  const fileInput = page.locator('input[type="file"]').first();
  await fileInput.setInputFiles(allFiles);

  // Poll upload completion & sample JS heap every 10s
  const heapTimer = setInterval(async () => {
    try {
      const metrics = await cdp.send("Performance.getMetrics");
      const used = metrics.metrics.find((m) => m.name === "JSHeapUsedSize")?.value ?? 0;
      const mb = Math.round((used / (1024 * 1024)) * 10) / 10;
      heapSamplesMb.push(mb);
      if (mb > peakHeapMb) peakHeapMb = mb;
    } catch {
      // Ignore if page closed
    }
  }, 10_000);

  try {
    await page.waitForFunction(
      () => {
        const text = document.body.innerText;
        return text.includes("Complete") || text.includes("Upload Complete");
      },
      undefined,
      { timeout: 15 * 60 * 1000 }
    );
  } finally {
    clearInterval(heapTimer);
  }

  const durationSec = Math.max(0.1, (Date.now() - startMs) / 1000);
  const photosPerMinute = Math.round((validImageFiles.length / durationSec) * 60);

  // 3. Re-drop 10 files to verify duplicate skipping
  let duplicateSkipPassed = false;
  if (validImageFiles.length >= 10) {
    await fileInput.setInputFiles(validImageFiles.slice(0, 10));
    await page.waitForTimeout(3000);
    const bodyText = await page.locator("body").innerText();
    duplicateSkipPassed = bodyText.includes("duplicates skipped");
  }

  await browser.close();

  // 4. Audit storageUsedBytes
  const qAfter = await pool.query<{ storage_used_bytes: string }>(
    "SELECT storage_used_bytes FROM studios LIMIT 1"
  );
  const afterStorageBytes = Number(qAfter.rows[0]?.storage_used_bytes ?? 0);
  await pool.end();

  return {
    eventId: event.id,
    slug: event.slug,
    pin,
    baselineStorageBytes,
    afterStorageBytes,
    deltaStorageBytes: afterStorageBytes - baselineStorageBytes,
    originalBytesTotal,
    acceptedCount: validImageFiles.length,
    durationSec,
    photosPerMinute,
    peakHeapMb,
    heapSamplesMb,
    duplicateSkipPassed,
    errors,
  };
}
