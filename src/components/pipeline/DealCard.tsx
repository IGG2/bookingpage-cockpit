"use client";
import Link from "next/link";
import { dealHref } from "@/lib/today";
import { useState, useTransition } from "react";
import { updateDealAction } from "@/data/actions";
import type { DashboardData } from "@/data/service";
import { formatMoney, parseAmount } from "@/lib/money";
import { MilestoneForm, ResponseForm } from "@/components/outreach/SalesForms";
import { reminderReady } from "@/lib/sales-command";
import { formatInTimeZone } from "date-fns-tz";
import { TZ } from "@/lib/today";
import { SALES_OUTCOME_LABELS } from "@/lib/sales";
import { ContactPlan } from "./ContactPlan";
import { CustomerNotesPanel } from "./CustomerNotesPanel";
import { DealMoneyPanel } from "./DealMoneyPanel";
import { ReminderPanel } from "./ReminderPanel";
import { TAB_COLORS, WAIT_COLORS } from "@/lib/board";
import { differenceInCalendarDays, parseISO } from "date-fns";
import { localDay } from "@/lib/today";
import { BOOKING_SYSTEM_LABELS, CHANNEL_LABELS, CURRENCIES, DEAL_STAGES, SERVICE_LABELS, SERVICE_TYPES, STAGE_LABELS, type Currency, type DealStage, type Note, type ServiceType, type Touchpoint } from "@/lib/types";

type D = DashboardData["deals"][number];

const sections = ["Overzicht", "Communicatie", "Notities", "Product", "Automatisering", "Financiën"] as const;
const temperatures = {warm:"Warm", koud:"Koud", later:"Later", stop:"Geen interesse", gesloten:"Gesloten"};
const safeLink = (url: string | null | undefined) => url && /^https?:\/\//i.test(url) ? url : null;

export function DealCard({ deal, today, onMove, focused = false, history = [], notes = [] }: { deal: D; today: string; focused?: boolean; history?: Touchpoint[]; notes?: Note[]; onMove: (id: string, s: DealStage) => void }) {
  const [edit, setEdit] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [section, setSection] = useState<typeof sections[number]>("Overzicht");
  const [, start] = useTransition();
  const open = deal.stage !== "gewonnen" && deal.stage !== "verloren";
  const outreachHeld=deal.temperature==="stop"||deal.replyPending;
  const overdue = open && !outreachHeld && (!deal.next_action_date || deal.next_action_date < today);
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
    <article id={deal.id} draggable={!focused && !expanded && !edit} onDragStart={(e) => e.dataTransfer.setData("text/plain", deal.id)}
      data-stage={deal.stage} className="card min-w-0 rounded-[16px] p-3.5 text-sm space-y-3">
      <div className="flex justify-between gap-2">
        <button className="flex min-w-0 items-center gap-2 text-left text-[15px] font-semibold tracking-[-0.015em] hover:text-accent" onClick={() => setEdit((v) => !v)}>
          <i aria-hidden className={`size-2 shrink-0 rounded-full ${TAB_COLORS[deal.stage].dot}`} /><span className="min-w-0 break-all">{deal.contact_name}</span>
        </button>
        <span className="text-muted text-xs whitespace-nowrap tabular-nums">{deal.value_cents ? formatMoney({ cents: deal.value_cents, currency: deal.currency }) : "Waarde onbekend"}</span>
      </div>
      <p className="text-xs text-muted break-words">{[deal.contact_industry, deal.service && SERVICE_LABELS[deal.service]].filter(Boolean).join(" · ") || "Dienst nog te bepalen"}</p>
      <div className="flex flex-wrap gap-1" data-testid="status-badges">
        <span className={`pill ${deal.temperature==="warm" ? "bg-gold/25! text-[#8a4b00]!" : ""}`}>{deal.optOut ? "Afmelding" : temperatures[deal.temperature]}</span>
        {deal.contact_priority && <span className="pill" data-testid="prio">Prio {deal.contact_priority}</span>}
        {deal.stage === "benaderd" && deal.contact_last_out_channel && <span className="pill bg-sys-indigo/12! text-[#3634a3]!" data-testid="benaderd-via">via {CHANNEL_LABELS[deal.contact_last_out_channel]}</span>}
        {w && <span className={`pill ${WAIT_COLORS[w.level]}`} data-testid="wacht-badge">{w.days === 0 ? "Wacht op reactie · vandaag" : `Wacht ${w.days} ${w.days === 1 ? "dag" : "dagen"}`}{w.reminders ? ` · ${w.reminders}× herinnerd` : ""}</span>}
        {open && (deal.stage_since_estimated
          ? <span className="pill italic" title="Benadering: de exacte ingangsdatum van deze fase is onbekend (gerekend vanaf aanmaken)" data-testid="dagen-in-fase">≈{daysInStage}d in fase</span>
          : <span className="pill" title="Dagen in deze fase" data-testid="dagen-in-fase">{daysInStage}d in fase</span>)}
        {deal.contact_booking_system && <span className={`pill ${deal.contact_booking_system === "heeft" ? "bg-sys-purple/12! text-[#7a2a9e]!" : "bg-sys-blue/10! text-[#0058b8]!"}`} data-testid="segment-badge">{BOOKING_SYSTEM_LABELS[deal.contact_booking_system]}{deal.contact_booking_system_name ? ` (${deal.contact_booking_system_name})` : ""}</span>}
      </div>
      {open && (
        <div className="rounded-xl bg-bg px-3 py-2">
          <p className="text-xs font-medium text-muted">Volgende actie</p>
          <p className={`break-words font-medium ${overdue ? "text-danger" : ""}`} data-testid="volgende-actie">
            {deal.replyPending ? "Reactie beoordelen — niet benaderen" : deal.temperature==="stop" ? "Niet benaderen" : deal.next_action_date ? `${deal.next_action ?? "Opvolgen"} · ${deal.next_action_date}` : "Geen volgende stap"}
          </p>
        </div>
      )}
      <select aria-label={`Fase van ${deal.contact_name}`} value={deal.stage} onChange={(e) => onMove(deal.id, e.target.value as DealStage)} className="input py-1">
        {DEAL_STAGES.map((s) => <option key={s} value={s}>{STAGE_LABELS[s]}</option>)}
      </select>
      {!focused && <div className="flex flex-wrap items-center justify-between gap-2">
        <Link href={dealHref(deal.id)} className="text-xs font-medium text-accent hover:underline">Klantkaart openen</Link>
        <button type="button" className="text-xs text-accent min-h-9" data-testid="kaart-acties" aria-expanded={expanded} onClick={() => setExpanded(v=>!v)}>{expanded ? "Acties verbergen" : "Contact en acties"}</button>
      </div>}
      {focused && <nav aria-label="Klantkaart onderdelen" className="flex flex-wrap gap-2 border-b border-line pb-3">
        {sections.map(s=><button type="button" key={s} aria-pressed={section===s} onClick={()=>setSection(s)} className={`chip min-h-10 ${section===s?"bg-ink! text-white!":""}`}>{s}</button>)}
      </nav>}
      {focused && section==="Overzicht" && <section className="space-y-3" data-testid="klant-overzicht">
        <div className="grid gap-2 sm:grid-cols-2">
          <div className="rounded-xl bg-bg p-3"><p className="text-xs text-muted">Laatste contact</p><p>{history[0] ? formatInTimeZone(new Date(history[0].at),TZ,"dd-MM-yyyy HH:mm") : "Niet vastgelegd"}</p></div>
          <div className="rounded-xl bg-bg p-3"><p className="text-xs text-muted">Bronfase</p><p className="break-words">{deal.contact_phase || "Niet vastgelegd"}</p></div>
        </div>
        {deal.contact_pitch && <p className="break-words"><strong>Aanhaakpunt:</strong> {deal.contact_pitch}</p>}
        <div className="flex flex-wrap gap-2"><button type="button" className="btn-ghost" onClick={()=>setSection("Communicatie")}>Open communicatie</button>
        <button type="button" className="btn-ghost" onClick={()=>setEdit(v=>!v)}>Gegevens bewerken</button>
        <Link href={`/pipeline/${deal.id}/offerte`} className="btn-ghost">Bookingpage-offerte</Link>
        <Link href={`/offertes?deal=${deal.id}`} className="btn-ghost">Offertehistorie</Link>
        <Link href={`/pricing?klant=${deal.contact_id}`} className="btn-ghost">Klantprijzen</Link></div>
      </section>}
      {focused && <CustomerNotesPanel dealId={deal.id} notes={notes} hidden={section !== "Notities"} />}
      {((focused && section==="Communicatie") || (!focused && expanded)) && <section className="space-y-3 border-t border-line pt-3" data-testid="kaart-communicatie">
        {open && !outreachHeld && <ReminderPanel deal={deal} today={today} onMove={onMove}/>}
        {deal.contact_pitch && !focused && <p className="text-xs break-words text-muted">{deal.contact_pitch}</p>}
        {open && !outreachHeld && <ContactPlan deal={deal}/>}
        {outreachHeld && <p className="text-danger">{deal.replyPending ? "Beoordeel eerst de ontvangen reactie." : deal.optOut ? "Afmelding geregistreerd of te controleren; niet benaderen." : "Geen interesse geregistreerd; niet opnieuw benaderen."} <Link href="/verkoop/reacties" className="underline">Reactie-inbox</Link></p>}
        {!focused && <DealMoneyPanel deal={deal}/>}
        {focused && <div className="space-y-2">
          <h2 className="font-semibold">Contacthistorie</h2>
          {history.length===0 ? <p className="text-muted">Nog geen contactmomenten vastgelegd.</p> : <ul className="divide-y divide-line">
            {history.map(t=><li key={t.id} className="space-y-1 py-2">
              <p className="text-xs text-muted">{t.direction==="in"?"Ontvangen":"Verstuurd"} · {CHANNEL_LABELS[t.channel]} · {formatInTimeZone(new Date(t.at),TZ,"dd-MM HH:mm")}{t.deal_id===null?" · Contactniveau":""}</p>
              {t.note && <p className="break-words">{t.note}</p>}
              {t.direction==="in" && (t.sales_outcome ? <p className="text-xs">{SALES_OUTCOME_LABELS[t.sales_outcome]}</p> : <ResponseForm touch={t}/>)}
            </li>)}
          </ul>}
        </div>}
      </section>}
      {focused && section==="Product" && <section className="space-y-3" data-testid="kaart-product">
        <p><strong>Dienst:</strong> {deal.service ? SERVICE_LABELS[deal.service] : "Nog te bepalen"}</p>
        <p>Demo gedeeld: {deal.demo_sent_on ?? "Niet vastgelegd"}</p>
        <p>Demo geboekt: {deal.demo_booked_on ?? "Niet vastgelegd"}</p>
        <div className="flex flex-wrap gap-3">
          {safeLink(deal.demo_url) && <a className="text-accent" href={safeLink(deal.demo_url)!} target="_blank" rel="noopener noreferrer">Open demo ↗</a>}
          {safeLink(deal.quote_url) && <a className="text-accent" href={safeLink(deal.quote_url)!} target="_blank" rel="noopener noreferrer">Open offerte ↗</a>}
        </div>
        <MilestoneForm deal={deal}/>
        <button type="button" className="btn-ghost" onClick={()=>setEdit(v=>!v)}>Dealgegevens bewerken</button>
      </section>}
      {focused && section==="Automatisering" && <section className="space-y-3" data-testid="kaart-automatisering">
        <p className="font-medium">{outreachHeld ? "Geen automatische opvolging voorstellen" : reminderReady(deal,today) ? "Herinneringsconcept beschikbaar" : deal.next_action_date && deal.next_action_date>today ? `Opvolging gepland voor ${deal.next_action_date}` : "Volgende actie en voorwaarden controleren"}</p>
        <p className="text-muted">Een concept verstuurt niets. Automatische verzending vereist een gekoppeld kanaal, toestemming en een actieve reeks. Controleer de actuele status in de agent.</p>
        <div className="flex flex-wrap gap-2"><Link href="/outreach/agent" className="btn-ghost">Agent beheren</Link><Link href="/verkoop/reacties" className="btn-ghost">Reactie-inbox</Link></div>
      </section>}
      {focused && section==="Financiën" && <section className="space-y-3" data-testid="kaart-financien">
        <p><strong>Dealwaarde:</strong> {deal.value_cents ? formatMoney({cents:deal.value_cents,currency:deal.currency}) : "Nog niet vastgesteld"}</p>
        <p>Slagingskans: {deal.probability}% · Verwachte sluitdatum: {deal.expected_close ?? "Niet vastgesteld"}</p>
        <DealMoneyPanel deal={deal}/>
        <button type="button" className="btn-ghost" onClick={()=>setEdit(v=>!v)}>Financiën bewerken</button>
      </section>}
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
