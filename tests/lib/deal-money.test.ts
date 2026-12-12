import { expect, test } from "vitest";
import { dealMoney } from "@/lib/deal-money";
import { deal, payment, project } from "../fixtures";

test("aanbetaling, ontvangen en openstaand saldo; betalingen via project tellen mee; omrekening met koers", () => {
  const d = deal({ value_cents: 600000, currency: "SRD" });
  const pr = project({ deal_id: d.id });
  const m = dealMoney(d, [
    payment({ deal_id: d.id, amount_cents: 150000, type: "aanbetaling", status: "ontvangen" }),
    payment({ project_id: pr.id, amount_cents: 1000, currency: "USD", type: "eindbetaling", status: "ontvangen" }), // 1000 × 36,5 = 36500
    payment({ deal_id: d.id, amount_cents: 200000, type: "eindbetaling", status: "verwacht" }),
    payment({ deal_id: "ander", amount_cents: 999999, status: "ontvangen" }),
  ], [pr], 36.5);
  expect(m.deposit).toEqual({ cents: 150000, currency: "SRD" });
  expect(m.received.cents).toBe(186500);
  expect(m.expected.cents).toBe(200000);
  expect(m.outstanding.cents).toBe(413500);
  expect(m.pct).toBe(31);
});

test("zonder koers wordt een andere valuta niet meegeteld; saldo nooit negatief; geen waarde → geen %", () => {
  const d = deal({ value_cents: 10000, currency: "SRD" });
  const m = dealMoney(d, [payment({ deal_id: d.id, amount_cents: 500, currency: "USD", status: "ontvangen" }), payment({ deal_id: d.id, amount_cents: 20000, status: "ontvangen" })], [], null);
  expect(m.unconverted).toBe(1);
  expect(m.outstanding.cents).toBe(0);
  expect(m.pct).toBe(100);
  expect(dealMoney(deal({ value_cents: 0 }), [], [], null).pct).toBeNull();
});

test("betaling die via deal én project zichtbaar is, telt één keer", () => {
  const d = deal({ value_cents: 100000, currency: "SRD" });
  const pr = project({ deal_id: d.id });
  const m = dealMoney(d, [payment({ deal_id: d.id, project_id: pr.id, amount_cents: 30000, type: "aanbetaling", status: "ontvangen" })], [pr], null);
  expect(m.received.cents).toBe(30000);
  expect(m.deposit.cents).toBe(30000);
  expect(m.outstanding.cents).toBe(70000);
});

test("de directe dealkoppeling heeft voorrang bij een project van een andere deal", () => {
  const direct = deal({ id: "rechtstreeks", currency: "SRD" });
  const viaProject = deal({ id: "via-project", currency: "SRD" });
  const pr = project({ deal_id: viaProject.id });
  const payments = [payment({ deal_id: direct.id, project_id: pr.id, amount_cents: 30000, status: "ontvangen" })];
  expect(dealMoney(direct, payments, [pr], null).received.cents).toBe(30000);
  expect(dealMoney(viaProject, payments, [pr], null).received.cents).toBe(0);
});

test("openstaand saldo gebruikt alleen werkelijk ontvangen bedragen, niet verwachte", () => {
  const d = deal({ value_cents: 100000, currency: "SRD" });
  const m = dealMoney(d, [
    payment({ deal_id: d.id, amount_cents: 40000, type: "aanbetaling", status: "verwacht" }),
    payment({ deal_id: d.id, amount_cents: 60000, type: "eindbetaling", status: "verwacht" }),
  ], [], null);
  expect(m.received.cents).toBe(0);
  expect(m.deposit.cents).toBe(0); // een verwachte aanbetaling is nog geen aanbetaling
  expect(m.expected.cents).toBe(100000);
  expect(m.outstanding.cents).toBe(100000);
});
