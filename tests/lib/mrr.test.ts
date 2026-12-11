import { expect, test } from "vitest";
import { mrr } from "@/lib/mrr";
import { sub } from "../fixtures";

const asOf = new Date("2026-12-11T12:00:00Z");

test("alleen actieve subs", () => {
  const r = mrr([sub({ amount_cents: 5000 }), sub({ amount_cents: 3000, status: "gepauzeerd" }), sub({ amount_cents: 999, status: "gestopt" })], asOf, "USD", null);
  expect(r.total).toEqual({ cents: 5000, currency: "USD" });
});
test("start na asOf telt niet", () => {
  expect(mrr([sub({ amount_cents: 5000, start_date: "2027-01-01" })], asOf, "USD", null).total!.cents).toBe(0);
});
test("gemengde valuta met koers", () => {
  const r = mrr([sub({ amount_cents: 5000, currency: "USD" }), sub({ amount_cents: 100000, currency: "SRD" })], asOf, "SRD", 36);
  expect(r.total).toEqual({ cents: 280000, currency: "SRD" });
  expect(r.perCurrency).toEqual({ USD: 5000, SRD: 100000 });
});
