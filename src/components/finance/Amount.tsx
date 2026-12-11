import { formatMoney, type MoneySum } from "@/lib/money";
import type { Currency } from "@/lib/types";

/** Totaal in rapportagevaluta, of per valuta als er geen koers is. `inline` rendert als span (bruikbaar in tekst). */
export function Amount({ sum, to, className = "text-2xl font-semibold", inline = false }: { sum: MoneySum; to: Currency; className?: string; inline?: boolean }) {
  const Box = inline ? "span" : "div";
  if (sum.total) return <Box className={className}>{formatMoney(sum.total)}</Box>;
  const parts = (["SRD", "USD"] as const).filter((c) => sum.perCurrency[c] || c === to).map((c) => formatMoney({ cents: sum.perCurrency[c], currency: c }));
  if (inline) return <span className={className}>{parts.join(" + ")}</span>;
  return <div className={className}>{parts.map((p) => <div key={p}>{p}</div>)}</div>;
}
