"use client";
import Link from "next/link";
import { dealHref } from "@/lib/today";
import { useState, useTransition } from "react";
import { updateDealAction } from "@/data/actions";
import type { DashboardData } from "@/data/service";
import { formatMoney, parseAmount } from "@/lib/money";
import { ContactPlan } from "./ContactPlan";
import { DealMoneyPanel } from "./DealMoneyPanel";
import { ReminderPanel } from "./ReminderPanel";
import { TAB_COLORS, WAIT_COLORS } from "@/lib/board";
import { differenceInCalendarDays, parseISO } from "date-fns";
import { localDay } from "@/lib/today";
import { BOOKING_SYSTEM_LABELS, CHANNEL_LABELS, CURRENCIES, DEAL_STAGES, SERVICE_LABELS, SERVICE_TYPES, STAGE_LABELS, type Currency, type DealStage, type ServiceType } from "@/lib/types";

type D = DashboardData["deals"][number];

export function DealCard({ deal, today, onMove, focused = false }: { deal: D; today: string; focused?: boolean; onMove: (id: string, s: DealStage) => void }) {
  const [edit, setEdit] = useState(false);
  const [, start] = useTransition();
  const open = deal.stage !== "gewonnen" && deal.stage !== "verloren";
  const overdue = open && (!deal.next_action_date || deal.next_action_date < today);
  const daysInStage = Math.max(0, differenceInCalendarDays(parseISO(today), parseISO(localDay(new Date(deal.stage_changed_at)))));
  const w = deal.wait;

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
    <article id={deal.id} draggable onDragStart={(e) => e.dataTransfer.setData("text/plain", deal.id)}
      data-stage={deal.stage} className="card rounded-[16px] p-3.5 text-sm space-y-2.5 cursor-grab active:cursor-grabbing">
      <div className="flex justify-between gap-2">
        <button className="flex items-center gap-2 text-left text-[15px] font-semibold tracking-[-0.015em] hover:text-accent" onClick={() => setEdit((v) => !v)}>
          <i aria-hidden className={`size-2 shrink-0 rounded-full ${TAB_COLORS[deal.stage].dot}`} />{deal.contact_name}
        </button>
        <span className="text-muted whitespace-nowrap tabular-nums">{formatMoney({ cents: deal.value_cents, currency: deal.currency })}</span>
      </div>
      <div className="flex flex-wrap gap-1" data-testid="status-badges">
        {deal.stage === "benaderd" && deal.contact_last_out_channel && <span className="pill bg-sys-indigo/12! text-[#3634a3]!" data-testid="benaderd-via">via {CHANNEL_LABELS[deal.contact_last_out_channel]}</span>}
        {w && <span className={`pill ${WAIT_COLORS[w.level]}`} data-testid="wacht-badge">{w.days === 0 ? "Wacht op reactie · vandaag" : `Wacht ${w.days} ${w.days === 1 ? "dag" : "dagen"}`}{w.reminders ? ` · ${w.reminders}× herinnerd` : ""}</span>}
        {open && (deal.stage_since_estimated
          ? <span className="pill italic" title="Benadering: de exacte ingangsdatum van deze fase is onbekend (gerekend vanaf aanmaken)" data-testid="dagen-in-fase">≈{daysInStage}d in fase</span>
          : <span className="pill" title="Dagen in deze fase" data-testid="dagen-in-fase">{daysInStage}d in fase</span>)}
        {deal.contact_booking_system && <span className={`pill ${deal.contact_booking_system === "heeft" ? "bg-sys-purple/12! text-[#7a2a9e]!" : "bg-sys-blue/10! text-[#0058b8]!"}`} data-testid="segment-badge">{BOOKING_SYSTEM_LABELS[deal.contact_booking_system]}{deal.contact_booking_system_name ? ` (${deal.contact_booking_system_name})` : ""}</span>}
      </div>
      {(deal.service || deal.contact_priority || deal.contact_phase) && (
        <div className="flex flex-wrap gap-1">
          {deal.contact_priority && <span className={`pill ${deal.contact_priority === "A" ? "bg-gold/25! text-[#8a4b00]!" : ""}`} data-testid="prio">Prio {deal.contact_priority}</span>}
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
      {!focused && <Link href={dealHref(deal.id)} className="block text-xs text-accent hover:underline">Klantkaart openen</Link>}
      <DealMoneyPanel deal={deal} />
      {open ? <ReminderPanel deal={deal} onMove={onMove} /> : null}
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
