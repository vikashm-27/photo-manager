import { Pool } from "pg";

export interface FaceIndexStressResult {
  indexedPhotos: number;
  indexedFaces: number;
  durationSec: number;
  avgSecPerPhoto: number;
  totalDbRows: number;
  invalidDimCount: number;
  nonNormalizedCount: number;
}

export async function runFaceIndexStress(config: {
  apiUrl: string;
  adminEmail: string;
  adminPassword: string;
  databaseUrl: string;
  eventId: string;
}): Promise<FaceIndexStressResult> {
  const loginRes = await fetch(`${config.apiUrl}/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      email: config.adminEmail,
      password: config.adminPassword,
    }),
  });
  if (!loginRes.ok) throw new Error(`Admin login failed (${loginRes.status})`);
  const adminCookie = (loginRes.headers.get("set-cookie") || "").split(";")[0];

  const startMs = Date.now();
  const res = await fetch(
    `${config.apiUrl}/admin/events/${config.eventId}/index-faces`,
    {
      method: "POST",
      headers: { Cookie: adminCookie },
      signal: AbortSignal.timeout(15 * 60 * 1000),
    }
  );
  if (!res.ok) {
    throw new Error(`index-faces failed (${res.status}): ${await res.text()}`);
  }
  const data = (await res.json()) as {
    indexedPhotos: number;
    indexedFaces: number;
  };
  const durationSec = Math.max(0.1, (Date.now() - startMs) / 1000);
  const avgSecPerPhoto =
    data.indexedPhotos > 0 ? durationSec / data.indexedPhotos : 0;

  // Verify pgvector 512-dim & L2 normalization in Neon
  const pool = new Pool({ connectionString: config.databaseUrl });
  try {
    const check = await pool.query<{
      total: number;
      invalid_dim: number;
      non_norm: number;
    }>(
      `
      SELECT
        count(*)::int AS total,
        count(*) FILTER (WHERE vector_dims(descriptor) <> 512)::int AS invalid_dim,
        count(*) FILTER (
          WHERE (descriptor <#> descriptor) * -1 < 0.98
             OR (descriptor <#> descriptor) * -1 > 1.02
        )::int AS non_norm
      FROM photo_faces
      WHERE event_id = $1
      `,
      [config.eventId]
    );
    const row = check.rows[0];
    return {
      indexedPhotos: data.indexedPhotos,
      indexedFaces: data.indexedFaces,
      durationSec,
      avgSecPerPhoto,
      totalDbRows: row?.total ?? 0,
      invalidDimCount: row?.invalid_dim ?? 0,
      nonNormalizedCount: row?.non_norm ?? 0,
    };
  } finally {
    await pool.end();
  }
}
