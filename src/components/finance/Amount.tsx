import { formatMoney, type MoneySum } from "@/lib/money";
import type { Currency } from "@/lib/types";

/** Totaal in rapportagevaluta, of per valuta als er geen koers is. */
export function Amount({ sum, to, className = "text-2xl font-semibold" }: { sum: MoneySum; to: Currency; className?: string }) {
  if (sum.total) return <div className={className}>{formatMoney(sum.total)}</div>;
  return (
    <div className={className}>
      {(["SRD", "USD"] as const).filter((c) => sum.perCurrency[c] || c === to).map((c) => (
        <div key={c}>{formatMoney({ cents: sum.perCurrency[c], currency: c })}</div>
      ))}
    </div>
  );
}
