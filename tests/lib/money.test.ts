import { expect, test } from "vitest";
import { convert, formatMoney, latestRate, sumMoney } from "@/lib/money";
import type { FxRate } from "@/lib/types";

test("USD→SRD", () => expect(convert({ cents: 1000, currency: "USD" }, "SRD", 36.5)).toEqual({ cents: 36500, currency: "SRD" }));
test("zelfde valuta zonder koers", () => expect(convert({ cents: 5, currency: "SRD" }, "SRD", null)).toEqual({ cents: 5, currency: "SRD" }));
test("ontbrekende koers → null", () => expect(convert({ cents: 1, currency: "USD" }, "SRD", null)).toBeNull());
test("sum zonder koers houdt per valuta bij", () => {
  const r = sumMoney([{ cents: 100, currency: "USD" }, { cents: 200, currency: "SRD" }], "SRD", null);
  expect(r.total).toBeNull();
  expect(r.perCurrency).toEqual({ USD: 100, SRD: 200 });
});
test("sum met koers geeft één totaal", () => {
  const r = sumMoney([{ cents: 100, currency: "USD" }, { cents: 200, currency: "SRD" }], "SRD", 36);
  expect(r.total).toEqual({ cents: 3800, currency: "SRD" });
});
test("sum van alleen doelvaluta zonder koers geeft totaal", () =>
  expect(sumMoney([{ cents: 200, currency: "SRD" }], "SRD", null).total).toEqual({ cents: 200, currency: "SRD" }));
test("afronding naar hele centen", () => expect(convert({ cents: 333, currency: "SRD" }, "USD", 36.5)!.cents).toBe(9));
test("format", () => expect(formatMoney({ cents: 125000, currency: "SRD" })).toBe("SRD 1.250,00"));
test("format USD", () => expect(formatMoney({ cents: 4000, currency: "USD" })).toBe("USD 40,00"));
test("latestRate pakt meest recente ≤ datum", () =>
  expect(latestRate([{ date: "2026-12-01", usd_to_srd: 36 }, { date: "2026-12-10", usd_to_srd: 37 }, { date: "2026-12-20", usd_to_srd: 38 }] as FxRate[], new Date("2026-12-11"))).toBe(37));
test("latestRate zonder koersen → null", () => expect(latestRate([], new Date())).toBeNull());

import { parseAmount } from "@/lib/money";
test("parseAmount: Nederlandse notatie", () => expect(parseAmount("1.250,50")).toBe(125050));
test("parseAmount: alleen komma", () => expect(parseAmount("40,5")).toBe(4050));
test("parseAmount: punt als decimaal", () => expect(parseAmount("100.50")).toBe(10050));
test("parseAmount: punt als duizendtal", () => expect(parseAmount("1.250")).toBe(125000));
test("parseAmount: heel getal", () => expect(parseAmount("300")).toBe(30000));
test("parseAmount: leeg → 0", () => expect(parseAmount("")).toBe(0));
test("parseAmount: onzin → NaN", () => expect(parseAmount("abc")).toBeNaN());
