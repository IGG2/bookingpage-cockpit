import { convert, type Money } from "./money";
import type { Currency, Deal, Payment, Project } from "./types";

export type DealMoney = {
  value: Money; deposit: Money; received: Money; expected: Money; outstanding: Money;
  /** % van de dealwaarde ontvangen (0–100), null zonder dealwaarde. */
  pct: number | null;
  /** Betalingen in een andere valuta zonder koers: niet meegeteld. */
  unconverted: number;
};

/**
 * Een directe dealkoppeling heeft voorrang. Zonder directe koppeling telt de betaling via het project mee.
 * Openstaand saldo = dealwaarde − ontvangen (nooit negatief).
 */
export function dealMoney(deal: Pick<Deal, "id" | "value_cents" | "currency">, payments: Payment[], projects: Pick<Project, "id" | "deal_id">[], usdToSrd: number | null): DealMoney {
  const projectIds = new Set(projects.filter((p) => p.deal_id === deal.id).map((p) => p.id));
  const mine = payments.filter((p) => (p.deal_id != null ? p.deal_id === deal.id : p.project_id !== null && projectIds.has(p.project_id)));
  const cur: Currency = deal.currency;
  let received = 0, deposit = 0, expected = 0, unconverted = 0;
  for (const p of mine) {
    const m = convert({ cents: p.amount_cents, currency: p.currency }, cur, usdToSrd);
    if (!m) { unconverted++; continue; }
    if (p.status === "ontvangen") {
      received += m.cents;
      if (p.type === "aanbetaling") deposit += m.cents;
    } else expected += m.cents;
  }
  const money = (cents: number): Money => ({ cents, currency: cur });
  return {
    value: money(deal.value_cents), deposit: money(deposit), received: money(received), expected: money(expected),
    outstanding: money(Math.max(0, deal.value_cents - received)),
    pct: deal.value_cents > 0 ? Math.min(100, Math.round((received / deal.value_cents) * 100)) : null,
    unconverted,
  };
}
