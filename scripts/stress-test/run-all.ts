import "dotenv/config";
import { config as loadEnv } from "dotenv";
import { runUploadStress } from "./upload-stress.spec";
import { runFaceIndexStress } from "./face-index-stress";
import { runClientLoad } from "./client-load";

loadEnv({ path: ".env.stress" });

async function main() {
  const appUrl = process.env.APP_URL || "http://localhost:5173";
  const apiUrl = process.env.API_URL || "http://localhost:5000/api";
  const mediaUrl = process.env.MEDIA_URL || "http://localhost:5000/media";
  const adminEmail = process.env.ADMIN_EMAIL || "admin@yourdomain.com";
  const adminPassword = process.env.ADMIN_PASSWORD || "ChangeMe123!";
  const photosDir = process.env.TEST_PHOTOS_DIR;
  const selfiePath = process.env.TEST_SELFIE_PATH;
  const databaseUrl = process.env.DATABASE_URL;

  if (!photosDir || !selfiePath || !databaseUrl) {
    throw new Error(
      "Missing TEST_PHOTOS_DIR, TEST_SELFIE_PATH, or DATABASE_URL in .env.stress"
    );
  }

  const eventName = `STRESS_TEST_${Date.now()}`;
  console.log(`\n=== Starting Heavy Stress Test: ${eventName} ===`);

  // Part 1: Upload & Memory
  const uploadRes = await runUploadStress({
    appUrl,
    apiUrl,
    adminEmail,
    adminPassword,
    photosDir,
    eventName,
  });

  try {
    // Part 2: AuraFace-v1 Indexing & pgvector Integrity
    const faceRes = await runFaceIndexStress({
      apiUrl,
      adminEmail,
      adminPassword,
      databaseUrl,
      eventId: uploadRes.eventId,
    });

    // Part 3: Concurrent Client Gallery & Selfie Search
    const clientRes = await runClientLoad({
      apiUrl,
      mediaUrl,
      slug: uploadRes.slug,
      pin: uploadRes.pin,
      selfiePath,
    });

    // Print Benchmark Report
    console.log("\n================ STRESS TEST REPORT ================");
    console.log(`Upload: ${uploadRes.acceptedCount} photos in ${uploadRes.durationSec.toFixed(1)}s (${uploadRes.photosPerMinute} photos/min)`);
    console.log(`Memory: Peak JS Heap ${uploadRes.peakHeapMb} MB | Samples: [${uploadRes.heapSamplesMb.join(", ")}]`);
    console.log(`Quota:  Delta ${(uploadRes.deltaStorageBytes / 1024 / 1024).toFixed(2)} MB vs Original ${(uploadRes.originalBytesTotal / 1024 / 1024).toFixed(2)} MB`);
    console.log(`Dedupe: ${uploadRes.duplicateSkipPassed ? "PASS" : "FAIL"}`);
    console.log(`Faces:  ${faceRes.indexedFaces} faces across ${faceRes.indexedPhotos} photos (${faceRes.avgSecPerPhoto.toFixed(2)}s/photo)`);
    console.log(`Vector: ${faceRes.totalDbRows} rows | Invalid Dim: ${faceRes.invalidDimCount} | Non-Norm: ${faceRes.nonNormalizedCount}`);
    console.log(`Load:   ${clientRes.concurrentGuestsOk}/20 guests OK | Concurrent Heart: ${clientRes.concurrentHeartPassed ? "PASS" : "FAIL"}`);
    console.log(`Selfie: p95=${clientRes.selfieP95Ms}ms | Matches=${clientRes.selfieMatchedCount} | Non-face 400=${clientRes.nonFaceReturned400 ? "PASS" : "FAIL"}`);
    console.log("====================================================\n");
  } finally {
    // Part 4: Isolated Cleanup
    const loginRes = await fetch(`${apiUrl}/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: adminEmail, password: adminPassword }),
    });
    const cookie = (loginRes.headers.get("set-cookie") || "").split(";")[0];
    const delRes = await fetch(`${apiUrl}/admin/events/${uploadRes.eventId}`, {
      method: "DELETE",
      headers: { Cookie: cookie },
    });
    console.log(`Cleanup event ${eventName}: HTTP ${delRes.status}`);
  }
}

main().catch((err) => {
  console.error("STRESS TEST FAILED:", err);
  process.exit(1);
});
