import "dotenv/config";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import bcrypt from "bcryptjs";
import { eq } from "drizzle-orm";
import { db, pool } from "./index";
import { events, folders, photos } from "./schema";

async function seedHarsiMarriage() {
  const slug = "harsi-marriage";
  const existing = await db.select().from(events).where(eq(events.slug, slug));
  if (existing.length > 0) {
    console.log("Event 'harsi marriage' already exists:", existing[0].id);
    return existing[0];
  }

  const passwordHash = await bcrypt.hash("harsi2026", 10);
  const [event] = await db
    .insert(events)
    .values({
      slug,
      name: "harsi marriage",
      clientName: "Harsi",
      eventDate: "2026-12-12",
      selectionLimit: 100,
      passwordHash,
      watermarkEnabled: false,
      status: "ready",
    })
    .returning();

  const ceremonyNames = ["Haldi", "Sangeet", "Wedding", "Reception"];
  const createdFolders = [];
  for (let i = 0; i < ceremonyNames.length; i++) {
    const [folder] = await db
      .insert(folders)
      .values({
        eventId: event.id,
        name: ceremonyNames[i],
        sortOrder: i,
      })
      .returning();
    createdFolders.push(folder);
  }

  // Copy 6 real portrait images into local-media for this event
  const samplesDir = path.resolve(process.cwd(), "local-media", "samples");
  const sampleFiles = [
    "person1_bride.jpg",
    "person2_groom.jpg",
    "person3_sister.jpg",
    "person4_friend.jpg",
    "person5_mom.jpg",
    "person6_dad.jpg",
  ];

  const thumbsDir = path.resolve(process.cwd(), "local-media", "events", event.id, "thumbs");
  const previewsDir = path.resolve(process.cwd(), "local-media", "events", event.id, "previews");
  fs.mkdirSync(thumbsDir, { recursive: true });
  fs.mkdirSync(previewsDir, { recursive: true });

  for (let s = 0; s < sampleFiles.length; s++) {
    const src = path.join(samplesDir, sampleFiles[s]);
    const destName = `sample_${s + 1}.jpg`;
    fs.copyFileSync(src, path.join(thumbsDir, destName));
    fs.copyFileSync(src, path.join(previewsDir, destName));
  }

  // Insert 1,000 photos (250 per ceremony folder)
  const totalPhotos = 1000;
  const rows = [];
  const baseTime = Date.now() - totalPhotos * 1000;

  for (let i = 0; i < totalPhotos; i++) {
    const folder = createdFolders[Math.floor(i / 250)];
    const sampleIdx = (i % sampleFiles.length) + 1;
    const num = String(i + 1).padStart(4, "0");
    rows.push({
      id: crypto.randomUUID(),
      eventId: event.id,
      folderId: folder.id,
      originalFilename: `HARSI_${folder.name.toUpperCase()}_${num}.JPG`,
      thumbKey: `events/${event.id}/thumbs/sample_${sampleIdx}.jpg`,
      previewKey: `events/${event.id}/previews/sample_${sampleIdx}.jpg`,
      width: 1280,
      height: 1280,
      blurhash: "LKO2?U%2Tw=w]~RBVZRi};RPxuwH",
      fileSizeBytes: 512000 + (i % 100) * 1024,
      lastModifiedMs: baseTime + i * 1000,
      status: "ready" as const,
      createdAt: new Date(baseTime + i * 1000),
    });
  }

  // Insert in chunks of 250
  for (let start = 0; start < rows.length; start += 250) {
    await db.insert(photos).values(rows.slice(start, start + 250));
  }

  console.log(`Created event '${event.name}' (${event.id}) with ${totalPhotos} photos across 4 ceremonies.`);
  return event;
}

seedHarsiMarriage()
  .then(async () => {
    await pool.end();
    process.exit(0);
  })
  .catch(async (err) => {
    console.error("Failed to seed harsi marriage:", err);
    await pool.end();
    process.exit(1);
  });
