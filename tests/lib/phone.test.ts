import { expect, test } from "vitest";
import { normalizePhone, PHONE_CASES } from "@/lib/phone";

test.each(PHONE_CASES)("normalizePhone(%j) = %j", (raw, expected) => {
  expect(normalizePhone(raw)).toBe(expected);
});

test("alle gevallen zijn fictief: Surinaamse voorbeelden gebruiken het 555-patroon of een vaste lijn van 6 cijfers", () => {
  for (const [, out] of PHONE_CASES) if (out?.startsWith("+597")) expect(out).toMatch(/^\+597(555\d{4}|4\d{5})$/);
});
