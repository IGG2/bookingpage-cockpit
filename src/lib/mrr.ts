import { sumMoney, type MoneySum } from "./money";
import { isoDay } from "./period";
import type { Currency, Subscription } from "./types";

export const isActiveOn = (s: Subscription, day: string) => s.status === "actief" && s.start_date <= day;

export function mrr(subs: Subscription[], asOf: Date, to: Currency, rate: number | null): MoneySum {
  const day = isoDay(asOf);
  return sumMoney(subs.filter((s) => isActiveOn(s, day)).map((s) => ({ cents: s.amount_cents, currency: s.currency })), to, rate);
}
