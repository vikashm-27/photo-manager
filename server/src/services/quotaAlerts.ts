import { eq } from "drizzle-orm";
import { db } from "../db";
import { studios, users } from "../db/schema";
import { BRAND } from "../config/brand";

export type QuotaStatus = "ok" | "warning_80" | "critical_90" | "full_100";

export function computeQuotaInfo(usedBytes: number, limitBytes: number) {
  const safeLimit = Math.max(limitBytes, 1);
  const percentUsed = Math.min(100, Math.round((usedBytes / safeLimit) * 100));
  let status: QuotaStatus = "ok";
  if (percentUsed >= 100) status = "full_100";
  else if (percentUsed >= 90) status = "critical_90";
  else if (percentUsed >= 80) status = "warning_80";
  return { usedBytes, limitBytes, percentUsed, status };
}

async function sendEmail(to: string[], subject: string, text: string) {
  const apiKey = process.env.RESEND_API_KEY;
  if (!apiKey) {
    console.log(`[QuotaAlert] (Email skipped - no RESEND_API_KEY) To: ${to.join(", ")} | ${subject}`);
    return;
  }
  try {
    await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from: `${BRAND.appName} <${BRAND.fromEmail}>`,
        to,
        subject,
        text,
      }),
    });
  } catch (err) {
    console.error("[QuotaAlert] Failed to send email:", err);
  }
}

export async function checkAndSendQuotaAlert(studioId: string): Promise<void> {
  const [studio] = await db
    .select({
      id: studios.id,
      name: studios.name,
      storageUsedBytes: studios.storageUsedBytes,
      storageLimitBytes: studios.storageLimitBytes,
      lastQuotaAlertPct: studios.lastQuotaAlertPct,
    })
    .from(studios)
    .where(eq(studios.id, studioId))
    .limit(1);

  if (!studio) return;

  const { percentUsed } = computeQuotaInfo(studio.storageUsedBytes, studio.storageLimitBytes);
  const threshold = percentUsed >= 100 ? 100 : percentUsed >= 90 ? 90 : percentUsed >= 80 ? 80 : 0;

  if (threshold === 0 || threshold <= studio.lastQuotaAlertPct) {
    return;
  }

  await db
    .update(studios)
    .set({ lastQuotaAlertPct: threshold })
    .where(eq(studios.id, studioId));

  const admins = await db
    .select({ email: users.email })
    .from(users)
    .where(eq(users.studioId, studioId));

  const recipients = Array.from(
    new Set([
      ...admins.map((a) => a.email),
      ...(BRAND.adminNotifyEmail ? [BRAND.adminNotifyEmail] : []),
    ])
  );

  if (recipients.length === 0) return;

  const usedGb = (studio.storageUsedBytes / (1024 ** 3)).toFixed(2);
  const limitGb = (studio.storageLimitBytes / (1024 ** 3)).toFixed(2);

  await sendEmail(
    recipients,
    `[${BRAND.appName}] Storage ${threshold}% full (${studio.name})`,
    `Your studio "${studio.name}" has reached ${percentUsed}% (${usedGb} GB / ${limitGb} GB) of its storage quota.\n\nExisting client galleries remain active, but new uploads will pause at 100%.`
  );
}
