"use client";
import { useState, useTransition } from "react";
import { updateDealAction } from "@/data/actions";
import type { DashboardData } from "@/data/service";
import { formatMoney, parseAmount } from "@/lib/money";
import { ContactPlan } from "./ContactPlan";
import { CURRENCIES, DEAL_STAGES, SERVICE_LABELS, SERVICE_TYPES, STAGE_LABELS, type Currency, type DealStage, type ServiceType } from "@/lib/types";

type D = DashboardData["deals"][number];

export function DealCard({ deal, today, onMove }: { deal: D; today: string; onMove: (id: string, s: DealStage) => void }) {
  const [edit, setEdit] = useState(false);
  const [, start] = useTransition();
  const open = deal.stage !== "gewonnen" && deal.stage !== "verloren";
  const overdue = open && (!deal.next_action_date || deal.next_action_date < today);

  function save(fd: FormData) {
    const s = (k: string) => String(fd.get(k) ?? "").trim();
    start(async () => {
      await updateDealAction(deal.id, {
        service: (s("service") || null) as ServiceType | null,
        value_cents: parseAmount(s("value")),
        currency: s("currency") as Currency,
        probability: Number(s("probability") || 0),
        next_action: s("next_action") || null,
        next_action_date: s("next_action_date") || null,
        expected_close: s("expected_close") || null,
      });
      setEdit(false);
    });
  }

  return (
    <article id={deal.id} draggable onDragStart={(e) => e.dataTransfer.setData("text/plain", deal.id)} className="card p-3 text-sm space-y-2 cursor-grab">
      <div className="flex justify-between gap-2">
        <button className="font-medium text-left hover:underline" onClick={() => setEdit((v) => !v)}>{deal.contact_name}</button>
        <span className="text-muted whitespace-nowrap">{formatMoney({ cents: deal.value_cents, currency: deal.currency })}</span>
      </div>
      {(deal.service || deal.contact_priority || deal.contact_phase) && (
        <div className="flex flex-wrap gap-1">
          {deal.contact_priority && <span className={`pill ${deal.contact_priority === "A" ? "bg-gold/30!" : ""}`} data-testid="prio">Prio {deal.contact_priority}</span>}
          {deal.service && <span className="pill">{SERVICE_LABELS[deal.service]}</span>}
          {deal.contact_phase && <span className="pill text-muted">{deal.contact_phase}</span>}
        </div>
      )}
      {open && (
        <p className={overdue ? "text-danger" : "text-muted"}>
          {deal.next_action_date ? `${deal.next_action ?? "Opvolgen"} · ${deal.next_action_date}` : "Geen volgende stap"}
        </p>
      )}
      <select aria-label={`Fase van ${deal.contact_name}`} value={deal.stage} onChange={(e) => onMove(deal.id, e.target.value as DealStage)} className="input py-1">
        {DEAL_STAGES.map((s) => <option key={s} value={s}>{STAGE_LABELS[s]}</option>)}
      </select>
      {deal.contact_pitch && <p className="text-xs text-muted" title="Aanhaakpunt (intern)">💡 {deal.contact_pitch}</p>}
      {open ? <ContactPlan deal={deal} /> : null}
      {edit && (
        <form action={save} className="space-y-2 border-t border-line pt-2">
          <div className="grid grid-cols-3 gap-2">
            <input name="value" aria-label="Waarde" inputMode="decimal" defaultValue={deal.value_cents / 100} className="input col-span-2" />
            <select name="currency" aria-label="Valuta" defaultValue={deal.currency} className="input">{CURRENCIES.map((c) => <option key={c}>{c}</option>)}</select>
          </div>
          <select name="service" aria-label="Dienst" defaultValue={deal.service ?? ""} className="input">
            <option value="">Dienst…</option>{SERVICE_TYPES.map((s) => <option key={s} value={s}>{SERVICE_LABELS[s]}</option>)}
          </select>
          <label className="block text-xs text-muted">Kans %<input name="probability" type="number" min={0} max={100} defaultValue={deal.probability} className="input" /></label>
          <input name="next_action" aria-label="Volgende actie" placeholder="Volgende actie" defaultValue={deal.next_action ?? ""} className="input" />
          <label className="block text-xs text-muted">Actiedatum<input name="next_action_date" type="date" defaultValue={deal.next_action_date ?? ""} className="input" /></label>
          <label className="block text-xs text-muted">Verwachte sluitdatum<input name="expected_close" type="date" defaultValue={deal.expected_close ?? ""} className="input" /></label>
          <button className="btn-primary w-full">Bewaren</button>
        </form>
      )}
    </article>
  );
}
