/**
 * Food barcodes (EAN-13, EAN-8, UPC-A, UPC-E, GTIN-14). Pure validation so a
 * misread or mistyped code is never sent to Open Food Facts. The OFF API pads
 * leading zeros itself, so a valid code is sent as read.
 */

/** GS1 mod-10 check: weights 3,1,3,1… from the digit left of the check digit. */
export function gtinChecksumValid(digits: string): boolean {
  if (!/^\d+$/.test(digits) || digits.length < 8) return false;
  let sum = 0;
  for (let i = digits.length - 2, w = 3; i >= 0; i--, w = w === 3 ? 1 : 3) sum += Number(digits[i]) * w;
  return (10 - (sum % 10)) % 10 === Number(digits[digits.length - 1]);
}

/** UPC-E (8 digits: number system 0/1, 6 data digits, check) → UPC-A (12 digits), or null. */
export function expandUpcE(code: string): string | null {
  if (!/^[01]\d{7}$/.test(code)) return null;
  const ns = code[0] as string;
  const d = code.slice(1, 7);
  const check = code[7] as string;
  const last = Number(d[5]);
  let body: string;
  if (last <= 2) body = `${d[0]}${d[1]}${d[5]}0000${d[2]}${d[3]}${d[4]}`;
  else if (last === 3) body = `${d[0]}${d[1]}${d[2]}00000${d[3]}${d[4]}`;
  else if (last === 4) body = `${d[0]}${d[1]}${d[2]}${d[3]}00000${d[4]}`;
  else body = `${d[0]}${d[1]}${d[2]}${d[3]}${d[4]}0000${d[5]}`;
  const upcA = `${ns}${body}${check}`;
  return gtinChecksumValid(upcA) ? upcA : null;
}

/**
 * Cleans a scanned or typed code (spaces and dashes allowed) and returns it
 * when its check digit is right, or null. UPC-E codes are expanded to UPC-A.
 */
export function normalizeBarcode(raw: string): string | null {
  const digits = raw.replace(/[\s-]/g, '');
  if (!/^\d+$/.test(digits)) return null;
  if (![8, 12, 13, 14].includes(digits.length)) return null;
  if (gtinChecksumValid(digits)) return digits;
  if (digits.length === 8) return expandUpcE(digits);
  return null;
}

/** Product reads are limited to 15/min per user by OFF; we stop at 12. */
export const LOOKUP_LIMIT = 12;
