import fs from "node:fs";

export interface ClientLoadResult {
  concurrentGuestsOk: number;
  concurrentHeartPassed: boolean;
  selfieP95Ms: number;
  selfieMatchedCount: number;
  nonFaceReturned400: boolean;
}

export async function runClientLoad(config: {
  apiUrl: string;
  mediaUrl: string;
  slug: string;
  pin: string;
  selfiePath: string;
}): Promise<ClientLoadResult> {
  // 1. 20 concurrent guests verify + fetch grid + sample thumbnail
  const guestCookies: string[] = [];
  let firstPhotoIds: string[] = [];
  let concurrentGuestsOk = 0;

  await Promise.all(
    Array.from({ length: 20 }, async (_, idx) => {
      const vRes = await fetch(`${config.apiUrl}/gallery/${config.slug}/verify`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password: config.pin }),
      });
      if (!vRes.ok) return;
      const cookie = (vRes.headers.get("set-cookie") || "").split(";")[0];
      if (idx < 5) guestCookies.push(cookie);

      const pRes = await fetch(`${config.apiUrl}/gallery/${config.slug}/photos?limit=50`, {
        headers: { Cookie: cookie },
      });
      if (!pRes.ok) return;
      const pData = (await pRes.json()) as {
        photos: Array<{ id: string; thumbKey: string }>;
      };
      if (idx === 0 && pData.photos.length > 0) {
        firstPhotoIds = pData.photos.slice(0, 20).map((p) => p.id);
        const thumbRes = await fetch(
          `${config.mediaUrl}/${pData.photos[0].thumbKey}`,
          { headers: { Cookie: cookie } }
        );
        if (!thumbRes.ok) return;
      }
      concurrentGuestsOk++;
    })
  );

  // 2. 5 guests concurrently hearting 20 photos
  let concurrentHeartPassed = false;
  if (guestCookies.length > 0 && firstPhotoIds.length > 0) {
    await Promise.all(
      guestCookies.map(async (cookie) => {
        for (const photoId of firstPhotoIds) {
          await fetch(`${config.apiUrl}/gallery/${config.slug}/selections`, {
            method: "POST",
            headers: { "Content-Type": "application/json", Cookie: cookie },
            body: JSON.stringify({ photoId }),
          });
        }
      })
    );
    const metaRes = await fetch(`${config.apiUrl}/gallery/${config.slug}/meta`, {
      headers: { Cookie: guestCookies[0] },
    });
    const metaData = (await metaRes.json()) as {
      event?: { totalSelected?: number };
    };
    concurrentHeartPassed = metaData.event?.totalSelected === firstPhotoIds.length;
  }

  // 3. 5 concurrent selfie searches
  const selfieB64 =
    "data:image/jpeg;base64," + fs.readFileSync(config.selfiePath).toString("base64");
  const latencies: number[] = [];
  let selfieMatchedCount = 0;

  await Promise.all(
    Array.from({ length: 5 }, async () => {
      const t0 = Date.now();
      const sRes = await fetch(`${config.apiUrl}/gallery/${config.slug}/face-search`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Cookie: guestCookies[0] || "",
        },
        body: JSON.stringify({ imageBase64: selfieB64 }),
      });
      latencies.push(Date.now() - t0);
      if (sRes.ok) {
        const sData = (await sRes.json()) as { photoIds?: string[] };
        selfieMatchedCount = sData.photoIds?.length ?? 0;
      }
    })
  );

  latencies.sort((a, b) => a - b);
  const selfieP95Ms = latencies[Math.min(latencies.length - 1, Math.floor(latencies.length * 0.95))] ?? 0;

  // 4. Non-face 400 check (valid 1x1 white PNG)
  const tinyBlank =
    "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==";
  const blankRes = await fetch(`${config.apiUrl}/gallery/${config.slug}/face-search`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Cookie: guestCookies[0] || "",
    },
    body: JSON.stringify({ imageBase64: tinyBlank }),
  });

  return {
    concurrentGuestsOk,
    concurrentHeartPassed,
    selfieP95Ms,
    selfieMatchedCount,
    nonFaceReturned400: blankRes.status === 400,
  };
}
