"use client";

import { Price, priceField, readPrice } from "@/lib/pricing";

type Pair = { setup: number; monthly: number };

export function PriceFields({ value, onChange, disabled }: {
  value: Pair; onChange: (patch: Partial<Pair>) => void; disabled?: boolean;
}) {
  return <div className="grid min-w-0 grid-cols-2 gap-3">
    {(["setup", "monthly"] as const).map(key => <label key={key} className="min-w-0 text-xs font-medium text-muted">
      {key === "setup" ? "Eenmalig" : "Per maand"}
      <input className="input mt-1 tabular-nums disabled:opacity-50" inputMode="decimal"
        required disabled={disabled} aria-invalid={!disabled && !Price.safeParse(value[key]).success}
        defaultValue={priceField(value[key])} onChange={event => onChange({ [key]: readPrice(event.target.value) })}
        onBlur={event => { if (Price.safeParse(value[key]).success) event.target.value = priceField(value[key]); }} />
    </label>)}
  </div>;
}
