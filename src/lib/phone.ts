// Normalizes Bangladeshi mobile numbers to E.164 (+8801XXXXXXXXX).
// Accepts local (01XXXXXXXXX), with-country-code (8801XXXXXXXXX / 8801XXXXXXXXX),
// or already-E.164 input.
export function normalizePhone(raw: string): string {
  const digits = raw.replace(/[^\d]/g, "");

  if (digits.startsWith("880") && digits.length === 13) {
    return `+${digits}`;
  }
  if (digits.startsWith("0") && digits.length === 11) {
    return `+88${digits}`;
  }
  if (digits.length === 10) {
    return `+880${digits}`;
  }
  // Fall back to a best-effort +<digits> so we never silently drop data;
  // callers should treat this as "unverified format" if it doesn't match above.
  return `+${digits}`;
}

export function isValidBdMobile(e164: string): boolean {
  return /^\+8801[3-9]\d{8}$/.test(e164);
}
