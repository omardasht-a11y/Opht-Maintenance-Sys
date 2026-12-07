/**
 * Builds a manual WhatsApp Web link (`https://web.whatsapp.com/send`) with a
 * pre-filled message so the admin/manager can notify a technician or client
 * with one click and press Send manually.
 */
export function buildWhatsAppWebUrl(
  phone: string | null | undefined,
  message: string,
): string | null {
  if (!phone) return null;
  const digits = phone.replace(/[^\d]/g, "");
  if (digits.length < 7) return null;
  const qs = new URLSearchParams({
    phone: digits,
    text: message,
  });
  return `https://web.whatsapp.com/send?${qs.toString()}`;
}
