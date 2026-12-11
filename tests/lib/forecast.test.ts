import { expect, test } from "vitest";
import { projectedIncome, realizedIncome } from "@/lib/forecast";
import { deal, payment, sub } from "../fixtures";

const dec = { start: new Date("2026-12-01T00:00:00Z"), end: new Date("2026-12-31T00:00:00Z") };
const base = { deals: [], payments: [], subs: [], period: dec, to: "USD" as const, rate: 36 };

test("deal 1000 USD × 50% sluit 20-12 → pipeline 500 USD", () => {
  const r = projectedIncome({ ...base, deals: [deal({ value_cents: 100000, currency: "USD", probability: 50, expected_close: "2026-12-20" })] });
  expect(r.parts.pipeline).toBe(50000);
  expect(r.total).toEqual({ cents: 50000, currency: "USD" });
});
test("deal buiten periode telt niet", () => {
  const r = projectedIncome({ ...base, deals: [deal({ value_cents: 100000, currency: "USD", expected_close: "2027-01-05" })] });
  expect(r.parts.pipeline).toBe(0);
});
test("gewonnen/verloren deals tellen niet in pipeline", () => {
  const r = projectedIncome({ ...base, deals: [
    deal({ value_cents: 100000, currency: "USD", stage: "gewonnen", expected_close: "2026-12-20" }),
    deal({ value_cents: 100000, currency: "USD", stage: "verloren", expected_close: "2026-12-20" }),
  ] });
  expect(r.parts.pipeline).toBe(0);
});
test("verwachte payment telt, ontvangen niet", () => {
  const r = projectedIncome({ ...base, payments: [
    payment({ amount_cents: 20000, currency: "USD", status: "verwacht", date: "2026-12-15" }),
    payment({ amount_cents: 99999, currency: "USD", status: "ontvangen", date: "2026-12-15" }),
  ] });
  expect(r.parts.expected).toBe(20000);
});
test("sub gestart 15 nov, periode dec–feb → 3 maanden recurring", () => {
  const r = projectedIncome({ ...base, period: { start: new Date("2026-12-01T00:00:00Z"), end: new Date("2027-02-28T00:00:00Z") },
    subs: [sub({ amount_cents: 4000, currency: "USD", start_date: "2026-11-15" })] });
  expect(r.parts.recurring).toBe(12000);
});
test("sub gestart halverwege periode telt vanaf startmaand", () => {
  const r = projectedIncome({ ...base, period: { start: new Date("2026-12-01T00:00:00Z"), end: new Date("2027-02-28T00:00:00Z") },
    subs: [sub({ amount_cents: 4000, currency: "USD", start_date: "2027-01-10" })] });
  expect(r.parts.recurring).toBe(8000);
});
test("gepauzeerde sub telt niet", () => {
  const r = projectedIncome({ ...base, subs: [sub({ amount_cents: 4000, status: "gepauzeerd" })] });
  expect(r.parts.recurring).toBe(0);
});
test("gemengd zonder koers → total null, perCurrency gevuld", () => {
  const r = projectedIncome({ ...base, rate: null, payments: [
    payment({ amount_cents: 20000, currency: "USD", date: "2026-12-15" }),
    payment({ amount_cents: 50000, currency: "SRD", date: "2026-12-15" }),
  ] });
  expect(r.total).toBeNull();
  expect(r.perCurrency).toEqual({ USD: 20000, SRD: 50000 });
});
test("realizedIncome: alleen ontvangen binnen periode", () => {
  const r = realizedIncome([
    payment({ amount_cents: 10000, currency: "USD", status: "ontvangen", date: "2026-12-05" }),
    payment({ amount_cents: 7000, currency: "USD", status: "verwacht", date: "2026-12-05" }),
    payment({ amount_cents: 3000, currency: "USD", status: "ontvangen", date: "2026-11-30" }),
  ], dec, "USD", null);
  expect(r.total).toEqual({ cents: 10000, currency: "USD" });
});
