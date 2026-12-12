"use client";
import { useState, useTransition } from "react";
import { recordDealPaymentAction } from "@/data/actions";
import type { DashboardData } from "@/data/service";
import { formatMoney, parseAmount } from "@/lib/money";
import { localDay } from "@/lib/today";

type D = DashboardData["deals"][number];

/** Aanbetaling, ontvangen en openstaand saldo per deal, met snelle invoer van een ontvangen betaling. */
export function DealMoneyPanel({ deal }: { deal: D }) {
  const [open, setOpen] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const m = deal.money;
  const show = deal.value_cents > 0 || m.received.cents > 0 || m.expected.cents > 0 || ["offerte", "gewonnen"].includes(deal.stage);
  if (!show) return null;

  function save(fd: FormData) {
    const cents = parseAmount(String(fd.get("amount") ?? ""));
    if (!Number.isFinite(cents) || cents <= 0) { setErr("Vul een geldig bedrag in."); return; }
    setErr(null);
    start(async () => {
      await recordDealPaymentAction(deal.id, {
        amount_cents: cents, currency: deal.currency, type: String(fd.get("type")) as "aanbetaling" | "eindbetaling",
        status: "ontvangen", date: localDay(new Date()),
      });
      setOpen(false);
    });
  }

  return (
    <div className="rounded-xl bg-bg/60 p-2 text-xs space-y-1" data-testid="geld">
      <div className="flex justify-between gap-2">
        <span>Aanbetaling: <strong data-testid="aanbetaling">{formatMoney(m.deposit)}</strong></span>
        <span>Saldo open: <strong data-testid="saldo" className={m.outstanding.cents > 0 && m.received.cents > 0 ? "text-orange-700" : ""}>{formatMoney(m.outstanding)}</strong></span>
      </div>
      {m.pct !== null && (
        <div className="h-1.5 rounded-full bg-line overflow-hidden" role="progressbar" aria-label="Betaald" aria-valuenow={m.pct} aria-valuemin={0} aria-valuemax={100}>
          <div className="h-full bg-emerald-600" style={{ width: `${m.pct}%` }} />
        </div>
      )}
      <div className="flex justify-between text-muted">
        <span>Ontvangen {formatMoney(m.received)}{m.pct !== null ? ` (${m.pct}%)` : ""}</span>
        {m.expected.cents > 0 && <span>Verwacht {formatMoney(m.expected)}</span>}
      </div>
      {m.unconverted > 0 && <p className="text-muted">{m.unconverted} betaling(en) in andere valuta zonder koers niet meegeteld.</p>}
      <button type="button" className="text-accent hover:underline" onClick={() => setOpen((v) => !v)} aria-expanded={open}>
        {open ? "Annuleren" : "Betaling vastleggen"}
      </button>
      {open && (
        <form action={save} className="flex gap-1 items-end">
          <label className="flex-1">Bedrag ({deal.currency})<input name="amount" inputMode="decimal" aria-label="Bedrag ontvangen" className="input py-1" /></label>
          <select name="type" aria-label="Soort betaling" className="input py-1 w-auto"><option value="aanbetaling">Aanbetaling</option><option value="eindbetaling">Eindbetaling</option></select>
          <button className="btn-primary py-1" disabled={pending}>Opslaan</button>
        </form>
      )}
      {err && <p className="text-danger" role="alert">{err}</p>}
    </div>
  );
}
