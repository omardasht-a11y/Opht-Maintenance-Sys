import { Resend } from "resend";

/**
 * Transactional email via Resend. Sending is enabled only when both
 * RESEND_API_KEY and EMAIL_FROM are configured; otherwise the call is
 * skipped with a server log so nothing is silently pretended to be sent.
 */
const apiKey = process.env.RESEND_API_KEY;
const from = process.env.EMAIL_FROM;
const resend = apiKey && from ? new Resend(apiKey) : null;

export function emailConfigured(): boolean {
  return resend !== null;
}

export async function sendEmail(input: {
  to: string;
  subject: string;
  text: string;
}): Promise<boolean> {
  if (!resend || !from) {
    console.warn(
      "[email] RESEND_API_KEY/EMAIL_FROM not configured; skipping email:",
      { to: input.to, subject: input.subject },
    );
    return false;
  }

  try {
    const { error } = await resend.emails.send({
      from,
      to: input.to,
      subject: input.subject,
      text: input.text,
    });
    if (error) {
      console.error("[email] send failed", error);
      return false;
    }
    return true;
  } catch (error) {
    console.error("[email] send threw", error);
    return false;
  }
}
