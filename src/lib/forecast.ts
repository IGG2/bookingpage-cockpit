import { convert, sumMoney, type Money, type MoneySum } from "./money";
import { inPeriod, isoDay, monthsInclusive, type Period } from "./period";
import type { Currency, Deal, Payment, Subscription } from "./types";

export type { Period } from "./period";

export type ProjectedIncome = MoneySum & { parts: { pipeline: number; expected: number; recurring: number } };

const OPEN = (d: Deal) => d.stage !== "gewonnen" && d.stage !== "verloren";

/** Geprojecteerd inkomen = pipeline × kans + verwachte betalingen + MRR × maanden. */
export function projectedIncome(input: {
  deals: Deal[]; payments: Payment[]; subs: Subscription[]; period: Period; to: Currency; rate: number | null;
}): ProjectedIncome {
  const { deals, payments, subs, period, to, rate } = input;
  const startDay = isoDay(period.start), endDay = isoDay(period.end);

  const pipeline: Money[] = deals
    .filter((d) => OPEN(d) && d.expected_close && inPeriod(d.expected_close, period))
    .map((d) => ({ cents: Math.round((d.value_cents * d.probability) / 100), currency: d.currency }));
  const expected: Money[] = payments
    .filter((p) => p.status === "verwacht" && inPeriod(p.date, period))
    .map((p) => ({ cents: p.amount_cents, currency: p.currency }));
  const recurring: Money[] = subs
    .filter((s) => s.status === "actief")
    .map((s) => {
      const from = s.start_date > startDay ? s.start_date : startDay;
      return { cents: s.amount_cents * monthsInclusive(from, endDay), currency: s.currency };
    });

  const part = (ms: Money[]) => ms.reduce((acc, m) => acc + (convert(m, to, rate)?.cents ?? 0), 0);
  return {
    ...sumMoney([...pipeline, ...expected, ...recurring], to, rate),
    parts: { pipeline: part(pipeline), expected: part(expected), recurring: part(recurring) },
  };
}

export function realizedIncome(payments: Payment[], period: Period, to: Currency, rate: number | null): MoneySum {
  return sumMoney(
    payments.filter((p) => p.status === "ontvangen" && inPeriod(p.date, period)).map((p) => ({ cents: p.amount_cents, currency: p.currency })),
    to, rate,
  );
}
