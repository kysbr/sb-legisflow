import "server-only";

/**
 * Sends one email through Resend's HTTP API. Settings come from .env.local
 * (or the Vercel project's environment variables):
 *   RESEND_API_KEY        required to send anything
 *   EMAIL_FROM            e.g. "SB LegisFlow <notices@your-domain>"; Resend's
 *                         test sender is used until a domain is verified
 *   EMAIL_TEST_RECIPIENT  optional: send every email to this one address
 *                         instead (for testing before launch)
 */
export type OutgoingEmail = {
  to: string;
  subject: string;
  text: string;
  html: string;
  ics?: { fileName: string; content: string };
};

export function emailConfigured(): boolean {
  return Boolean(process.env.RESEND_API_KEY);
}

export async function sendEmail(mail: OutgoingEmail): Promise<{ ok: true } | { ok: false; error: string }> {
  const key = process.env.RESEND_API_KEY;
  if (!key) return { ok: false, error: "RESEND_API_KEY is not set" };
  const testTo = process.env.EMAIL_TEST_RECIPIENT?.trim();

  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      from: process.env.EMAIL_FROM?.trim() || "SB LegisFlow 360 <onboarding@resend.dev>",
      to: [testTo || mail.to],
      subject: testTo ? `[Test for ${mail.to}] ${mail.subject}` : mail.subject,
      text: mail.text,
      html: mail.html,
      attachments: mail.ics
        ? [{ filename: mail.ics.fileName, content: Buffer.from(mail.ics.content).toString("base64"), content_type: "text/calendar; charset=utf-8" }]
        : undefined,
    }),
    signal: AbortSignal.timeout(15_000),
  }).catch((e: Error) => e);

  if (res instanceof Error) return { ok: false, error: res.message };
  if (!res.ok) {
    const body = await res.text().catch(() => "");
    return { ok: false, error: `Resend ${res.status}: ${body.slice(0, 300)}` };
  }
  return { ok: true };
}
