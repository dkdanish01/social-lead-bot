const MIN_PHONE_DIGITS = 7;
const MAX_PHONE_DIGITS = 15;

/**
 * Strips all non-digit characters from a phone number and validates basic E.164 length bounds.
 */
export function sanitizePhoneNumber(rawPhone: string): string {
  const digits = rawPhone.replace(/\D/g, "");

  if (digits.length < MIN_PHONE_DIGITS || digits.length > MAX_PHONE_DIGITS) {
    throw new Error(
      `Invalid WhatsApp phone number: expected ${MIN_PHONE_DIGITS}-${MAX_PHONE_DIGITS} digits after sanitization`
    );
  }

  return digits;
}

/**
 * Generates a valid `https://wa.me/<digits>?text=<urlEncodedMessage>` link.
 */
export function buildWhatsAppLink(rawPhone: string, prefillText?: string): string {
  const digits = sanitizePhoneNumber(rawPhone);
  const trimmedText = prefillText?.trim();

  if (!trimmedText) {
    return `https://wa.me/${digits}`;
  }

  return `https://wa.me/${digits}?text=${encodeURIComponent(trimmedText)}`;
}
