import crypto from "crypto";
import { Router } from "express";
import { eq } from "drizzle-orm";
import { db } from "../db";
import { billingWebhookEvents, studios } from "../db/schema";
import { getPlanEntitlements, type StudioPlan } from "../config/plans";

const router = Router();

function verifyRazorpaySignature(rawBody: Buffer, signature: string, secret: string): boolean {
  const expected = crypto.createHmac("sha256", secret).update(rawBody).digest("hex");
  const sigBuf = Buffer.from(signature, "utf8");
  const expBuf = Buffer.from(expected, "utf8");
  if (sigBuf.length !== expBuf.length) return false;
  return crypto.timingSafeEqual(sigBuf, expBuf);
}

router.post("/razorpay", async (req, res) => {
  const secret = process.env.RAZORPAY_WEBHOOK_SECRET;
  if (!secret) {
    res.status(503).json({ error: "Razorpay webhook secret is not configured" });
    return;
  }

  const signature = String(req.headers["x-razorpay-signature"] || "");
  const rawBody = Buffer.isBuffer(req.body) ? req.body : Buffer.from("");
  if (!signature || !rawBody.length || !verifyRazorpaySignature(rawBody, signature, secret)) {
    res.status(401).json({ error: "Invalid webhook signature" });
    return;
  }

  let payload: Record<string, any>;
  try {
    payload = JSON.parse(rawBody.toString("utf8"));
  } catch {
    res.status(400).json({ error: "Invalid JSON payload" });
    return;
  }

  const providerEventId =
    String(req.headers["x-razorpay-event-id"] || "") ||
    crypto.createHash("sha256").update(rawBody).digest("hex");
  const eventType = String(payload?.event || "unknown");

  // Idempotency guard: never process the same webhook event twice
  const [inserted] = await db
    .insert(billingWebhookEvents)
    .values({ providerEventId, eventType })
    .onConflictDoNothing({ target: billingWebhookEvents.providerEventId })
    .returning({ id: billingWebhookEvents.id });

  if (!inserted) {
    res.json({ ok: true, duplicate: true });
    return;
  }

  const subscription = payload?.payload?.subscription?.entity;
  const subscriptionId = subscription?.id ? String(subscription.id) : null;
  const notes = subscription?.notes || {};
  const studioId = notes.studioId ? String(notes.studioId) : null;
  const requestedPlan = String(notes.plan || "") as StudioPlan;

  if (studioId) {
    if (eventType === "subscription.activated" || eventType === "subscription.charged") {
      const ent = getPlanEntitlements(requestedPlan);
      await db
        .update(studios)
        .set({
          plan: ent.id,
          eventLimit: ent.eventLimit,
          storageLimitBytes: ent.storageLimitBytes,
          razorpaySubscriptionId: subscriptionId,
          subscriptionStatus: "active",
        })
        .where(eq(studios.id, studioId));
    } else if (eventType === "subscription.halted" || eventType === "subscription.pending") {
      await db
        .update(studios)
        .set({ subscriptionStatus: "past_due" })
        .where(eq(studios.id, studioId));
    } else if (eventType === "subscription.cancelled" || eventType === "subscription.completed") {
      await db
        .update(studios)
        .set({ subscriptionStatus: "cancelled" })
        .where(eq(studios.id, studioId));
    }
  }

  res.json({ ok: true });
});

export default router;
