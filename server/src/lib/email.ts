import { BRAND_NAME } from "../config/brand";

interface SendEmailOptions {
  to: string;
  subject: string;
  html: string;
  attachments?: Array<{ filename: string; content: string }>;
}

async function sendEmail(opts: SendEmailOptions): Promise<void> {
  const apiKey = process.env.RESEND_API_KEY;
  const from = process.env.EMAIL_FROM || `${BRAND_NAME} <noreply@vikashstudios.com>`;
  if (!apiKey) {
    console.log("[email] RESEND_API_KEY not set; skipping email:", {
      to: opts.to,
      subject: opts.subject,
    });
    return;
  }

  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      from,
      to: [opts.to],
      subject: opts.subject,
      html: opts.html,
      attachments: opts.attachments?.map((a) => ({
        filename: a.filename,
        content: Buffer.from(a.content, "utf-8").toString("base64"),
      })),
    }),
  });

  if (!res.ok) {
    const body = await res.text().catch(() => "");
    console.error("[email] Resend failed:", res.status, body);
  }
}

export async function sendSignupVerificationEmail(to: string, studioName: string) {
  await sendEmail({
    to,
    subject: `Welcome to ${studioName} — Studio Account Ready`,
    html: `
      <div style="font-family:sans-serif;max-width:520px;margin:0 auto;color:#18181b;">
        <h2 style="margin-bottom:8px;">Welcome, ${studioName}</h2>
        <p style="color:#52525b;font-size:14px;line-height:1.6;">
          Your studio workspace is ready on the Trial plan. You can now create event galleries,
          upload photos, and invite clients to select their album favourites.
        </p>
      </div>
    `,
  });
}

export async function sendSelectionSubmittedEmail(params: {
  to: string;
  eventName: string;
  clientName: string;
  totalSelected: number;
  selectionsUrl: string;
}) {
  await sendEmail({
    to: params.to,
    subject: `${params.clientName} submitted ${params.totalSelected} selections — ${params.eventName}`,
    html: `
      <div style="font-family:sans-serif;max-width:520px;margin:0 auto;color:#18181b;">
        <h2 style="margin-bottom:8px;">Client Selection Submitted</h2>
        <p style="color:#52525b;font-size:14px;line-height:1.6;">
          <strong>${params.clientName}</strong> has locked their final selection of
          <strong>${params.totalSelected}</strong> photographs for <strong>${params.eventName}</strong>.
        </p>
        <p style="margin-top:20px;">
          <a href="${params.selectionsUrl}" style="background:#18181b;color:#fff;padding:10px 18px;border-radius:999px;text-decoration:none;font-size:13px;">
            View Selections &amp; Export
          </a>
        </p>
      </div>
    `,
  });
}

export async function sendPreExpiryWarningEmail(params: {
  to: string;
  eventName: string;
  expiresAt: string;
  csvFilename: string;
  csvContent: string;
}) {
  await sendEmail({
    to: params.to,
    subject: `7-Day Expiry Warning: ${params.eventName}`,
    html: `
      <div style="font-family:sans-serif;max-width:520px;margin:0 auto;color:#18181b;">
        <h2 style="margin-bottom:8px;">Gallery Expiring Soon</h2>
        <p style="color:#52525b;font-size:14px;line-height:1.6;">
          Your event gallery <strong>${params.eventName}</strong> is scheduled to expire on
          <strong>${params.expiresAt}</strong>. Attached is a CSV backup of all current client selections.
        </p>
      </div>
    `,
    attachments: [{ filename: params.csvFilename, content: params.csvContent }],
  });
}
