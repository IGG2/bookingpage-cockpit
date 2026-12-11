/**
 * WhatsApp-/telefoonnummer naar E.164 ("+5975550101"), of null als het geen bruikbaar nummer is.
 * Surinaams nationaal nummer: 6–7 cijfers, eerste cijfer 2–9; met of zonder +597, 00597 of 0 ervoor.
 * Buitenlands: alleen met + of 00 en 8–15 cijfers.
 * Deze regels staan identiek in SQL (public.normalize_phone); tests bewaken dat ze gelijk blijven.
 */
export function normalizePhone(raw: string | null | undefined): string | null {
  if (raw == null) return null;
  // Zelfde witruimte-set als de SQL-versie (incl. harde spaties uit Excel).
  const s = String(raw).replace(/[\t\n\r\f\v \u00a0\u2007\u202f]+/g, " ").replace(/^ +| +$/g, "");
  if (!s || /[^0-9 +()./-]/.test(s)) return null;
  let digits = s.replace(/\D/g, "");
  let intl = s.startsWith("+");
  if (!intl && digits.startsWith("00")) { intl = true; digits = digits.slice(2); }
  const national = /^[2-9]\d{5,6}$/;
  if (digits.startsWith("597") && national.test(digits.slice(3))) return `+597${digits.slice(3)}`;
  if (intl) return /^[1-9]\d{7,14}$/.test(digits) && !digits.startsWith("597") ? `+${digits}` : null;
  if (national.test(digits)) return `+597${digits}`;
  if (digits.startsWith("0") && national.test(digits.slice(1))) return `+597${digits.slice(1)}`;
  return null;
}

/** Gedeelde testgevallen (fictieve nummers) voor de TypeScript- en SQL-versie. */
export const PHONE_CASES: [string | null, string | null][] = [
  ["+597 555 0101", "+5975550101"],
  ["+597 5550102", "+5975550102"],
  ["00597-555-0103", "+5975550103"],
  ["597 555 0104", "+5975550104"],
  ["555-0105", "+5975550105"],
  ["0555 0106", "+5975550106"],
  ["(597) 555.0107", "+5975550107"],
  ["+597 412345", "+597412345"],
  ["412345", "+597412345"],
  ["+1 555 010 0199", "+15550100199"],
  ["0031 20 555 0199", "+31205550199"],
  ["+597 0550101", null],
  ["+597 55501", null],
  ["5550101 x2", null],
  ["12345", null],
  ["", null],
  ["   ", null],
  [null, null],
  ["onbekend", null],
  ["+597 555 0101 / 555 0102", null],
  ["+597\u00a0555\u00a00108", "+5975550108"],
  ["\t555 0109\n", "+5975550109"],
  ["\u2003555 0110", null],
  ["++597 555 0111", "+5975550111"],
  ["+00597 555 0112", null],
];
