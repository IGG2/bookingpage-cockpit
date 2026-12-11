import type { Currency, FxRate } from "./types";

/** Geld altijd als hele centen + valuta. */
export type Money = { cents: number; currency: Currency };
export type MoneySum = { total: Money | null; perCurrency: Record<Currency, number> };

/** Zet om naar `to`; null als omrekenen nodig is en er geen koers is. */
export function convert(m: Money, to: Currency, usdToSrd: number | null): Money | null {
  if (m.currency === to) return { cents: m.cents, currency: to };
  if (!usdToSrd) return null;
  const cents = m.currency === "USD" ? m.cents * usdToSrd : m.cents / usdToSrd;
  return { cents: Math.round(cents), currency: to };
}

export function sumMoney(items: Money[], to: Currency, usdToSrd: number | null): MoneySum {
  const perCurrency: Record<Currency, number> = { SRD: 0, USD: 0 };
  let total = 0;
  let convertible = true;
  for (const m of items) {
    perCurrency[m.currency] += m.cents;
    const c = convert(m, to, usdToSrd);
    if (c) total += c.cents;
    else convertible = false;
  }
  return { total: convertible ? { cents: total, currency: to } : null, perCurrency };
}

const fmt = new Intl.NumberFormat("nl-NL", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export function formatMoney(m: Money): string {
  return `${m.currency} ${fmt.format(m.cents / 100)}`;
}

/** Meest recente koers op of vóór `onDate`. */
export function latestRate(rates: FxRate[], onDate: Date): number | null {
  const day = onDate.toISOString().slice(0, 10);
  let best: FxRate | null = null;
  for (const r of rates) if (r.date <= day && (!best || r.date > best.date)) best = r;
  return best ? Number(best.usd_to_srd) : null;
}

/**
 * Bedrag zoals de gebruiker het typt → centen. Komma = decimaal (NL); een punt is
 * decimaal alleen als er 1–2 cijfers achter staan en geen komma is ("100.50"), anders duizendtal.
 */
export function parseAmount(input: string): number {
  let s = input.trim().replace(/\s/g, "");
  if (!s) return 0;
  if (s.includes(",")) s = s.replace(/\./g, "").replace(",", ".");
  else if (!/^\d+\.\d{1,2}$/.test(s)) s = s.replace(/\./g, "");
  if (!/^\d+(\.\d+)?$/.test(s)) return NaN;
  return Math.round(Number(s) * 100);
}
