# Mementa SaaS Billing & Quotas Reference

Follow these rules whenever touching plans, limits, storage metering, or payments in `server/` and `client/`.

## 1. Commercial Plan Matrix (Single Source of Truth)
Keep all plan definitions centralized in `server/src/config/plans.ts` (mirrored as display constants in `client/`):

| Tier Key | Display Name | INR Price | Storage Cap | Active Events | Key Entitlements |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `free` | Free Pilot | ₹0 | 5 GB | 2 | AI face search, couple proofing, Mementa footer branding |
| `boutique` | Boutique | ₹699/mo (₹6,999/yr) | 100 GB | Unlimited | Studio logo & watermark, printable venue QR PDFs, album caps |
| `pro` | Studio Pro | ₹1,999/mo (₹19,999/yr) | 500 GB | Unlimited | Custom domain, zero Mementa branding, guest lead capture, priority indexing |

## 2. Server-Side Entitlement Enforcement
- **Never trust the frontend:** Every restricted action (creating an event beyond tier limits, requesting an R2 upload presign, toggling white-label branding, enabling custom domains, exporting guest leads) MUST validate entitlements in Express middleware or the route handler against the studio's persisted `plan_tier` and `subscription_status` in Neon.
- **Graceful Quota Behavior (Non-Breaking Rule):**
  - Track storage accurately using R2-verified byte sizes summed per `studio_id`.
  - Send proactive studio alerts at **80%**, **90%**, and **100%** usage using **Resend's HTTP API** (`resend` SDK)—never use SMTP ports (25/465/587), which are blocked on Render Free.
  - At **100% storage** or expired subscription: block **new photo uploads** and return HTTP `402` or `403` with a structured error code (`STORAGE_QUOTA_EXCEEDED`). **NEVER** disable existing live `/g/:slug` client galleries, block couples from submitting their album selections, or delete studio photos automatically.

## 3. Razorpay Subscription & Webhook Security
- **Graceful Local/Pilot Fallback:** If `RAZORPAY_KEY_ID` or `RAZORPAY_KEY_SECRET` is unset in env, expose a clean `"Upgrade Request / Test Mode"` path rather than crashing the Express server on boot.
- **Raw Body Signature Verification:** Mount the Razorpay webhook route (`/api/webhooks/razorpay`) with `express.raw({ type: 'application/json' })` BEFORE `express.json()`. Verify `x-razorpay-signature` using `crypto.timingSafeEqual` against HMAC-SHA256 of the raw body with `RAZORPAY_WEBHOOK_SECRET`. Reject invalid signatures with `400`.
- **Idempotency:** Store processed webhook event IDs (`x-razorpay-event-id`) in a `billing_webhook_events` table with a unique constraint. If an event ID already exists, return `200 OK` immediately without re-applying state changes.
- **Status Mapping:** Only mark `subscription_status = 'active'` on verified `subscription.activated` or `subscription.charged` events; downgrade gracefully on `subscription.cancelled` or `subscription.halted` after the current billing period ends.

## 4. Do Not
- Do NOT expose `RAZORPAY_KEY_SECRET` or `RAZORPAY_WEBHOOK_SECRET` to `client/` or `VITE_*` variables.
- Do NOT rely on client-side checkout callbacks alone to activate a paid plan—always treat verified webhooks (or server-side Razorpay signature verification of `razorpay_payment_id` + `razorpay_subscription_id`) as the source of truth.
- Do NOT break a wedding gallery that is already shared with a couple due to a billing or storage limit.
