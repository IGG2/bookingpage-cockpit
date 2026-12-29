"use client";

import Link from "next/link";
import { useState } from "react";
import type { OfferData, ToCheck } from "@/data/offers";
import { CHANNEL_NAMES, OFFER_STATES, type OfferState, type SentOffer } from "@/lib/offers";
import { matchesSalesSearch } from "@/lib/sales";
import { formatMoney } from "@/lib/money";
import { dealHref } from "@/lib/today";
import { OfferDashboard } from "./OfferDashboard";
import { OfferEntry } from "./OfferEntry";
import { DeliveryForm, useOfferChange } from "./DeliveryForm";

const dateLabel = (day: string) => day.split("-").reverse().join("-");
const states = { open: "bg-blue-50 text-blue-700", akkoord: "bg-green-50 text-green-800", afgewezen: "bg-red-50 text-red-700", vervangen: "bg-fill text-muted" };

function OfferRow({ row, today, onSaved }: { row: SentOffer; today: string; onSaved: (message: string) => void }) {
  const { submit, error, pending } = useOfferChange();
  const [state, setState] = useState<OfferState>(row.status);
  const latest = row.deliveries.at(-1)!;
  const channels = [...new Set(row.deliveries.map(d => CHANNEL_NAMES[d.channel]))];
  const amount = (cents: number) => formatMoney({ currency: row.currency, cents });
  return <details className="group min-w-0 py-4">
    <summary className="relative grid min-w-0 items-center gap-2 before:hidden! lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)_minmax(0,1fr)_8rem_1rem]">
      <div className="min-w-0">
        <p className="font-semibold text-accent [overflow-wrap:anywhere] max-lg:pr-5">{row.customer}</p>
        <p className="mt-1 text-xs text-muted [overflow-wrap:anywhere]">{row.reference} · {dateLabel(latest.day)} · {channels.join(" + ")}</p>
      </div>
      <div className="flex flex-wrap items-baseline justify-between gap-x-1 text-sm tabular-nums">
        <span className="text-muted lg:hidden">Eenmalig</span>{amount(row.setup)}
      </div>
      <div className="flex flex-wrap items-baseline justify-between gap-x-1 text-sm tabular-nums">
        <span className="text-muted lg:hidden">Per maand</span>{amount(row.monthly)}
      </div>
      <span className={`w-fit rounded-full px-2.5 py-1 text-xs font-medium ${states[row.status]}`}>{OFFER_STATES[row.status]}</span>
      <span aria-hidden className="text-lg text-muted transition-transform group-open:rotate-90 max-lg:absolute max-lg:top-0 max-lg:right-0">›</span>
    </summary>
    <div className="mt-4 space-y-4 rounded-2xl bg-bg p-4">
      <div className="flex flex-wrap gap-x-4 gap-y-2 text-sm">
        <Link href={dealHref(row.dealId)} className="text-accent">Klantkaart →</Link>
        {row.url && <a href={row.url} target="_blank" rel="noopener noreferrer" className="text-accent">Open document ↗</a>}
        {row.draftId && <Link href={`/pipeline/${row.dealId}/offerte?concept=${row.draftId}`} className="text-accent">Offerte bekijken / PDF →</Link>}
      </div>
      <div className="space-y-1">
        <h3 className="font-semibold [overflow-wrap:anywhere]">{row.name}</h3>
        {row.text && <p className="whitespace-pre-wrap text-sm [overflow-wrap:anywhere]">{row.text}</p>}
      </div>
      <form className="flex flex-wrap items-end gap-3" onSubmit={event => {
        event.preventDefault();
        submit({ kind: "status", id: row.id, status: state }, () => onSaved("Offertestatus bijgewerkt."));
      }}>
        <label className="text-sm">Offertestatus
          <select value={state} onChange={e => setState(e.target.value as OfferState)} className="input mt-1">
            {Object.entries(OFFER_STATES).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
          </select>
        </label>
        <button disabled={pending || state === row.status} className="btn-primary">Status opslaan</button>
        {error && <p className="text-sm text-danger" role="alert">{error}</p>}
      </form>
      <ul className="border-t border-line pt-3 text-sm">
        {row.deliveries.map(item => <li key={item.day + item.channel}>{dateLabel(item.day)} · Verstuurd via {CHANNEL_NAMES[item.channel]}</li>)}
      </ul>
      <details>
        <summary className="mb-2 text-sm font-medium text-accent">Extra verzending registreren</summary>
        <DeliveryForm target={{ id: row.id }} today={today} onSaved={() => onSaved("Verzending vastgelegd bij dezelfde offerte.")} />
      </details>
    </div>
  </details>;
}

type Section = "sent" | "drafts" | "review";
type Entry = { external: boolean; initial?: Partial<ToCheck> };

export function OfferRegister({ data, today, dealId }: { data: OfferData; today: string; dealId?: string }) {
  const [view, setView] = useState<Section>("sent");
  const [entry, setEntry] = useState<Entry>();
  const [q, setQ] = useState("");
  const [channel, setChannel] = useState("");
  const [status, setStatus] = useState("");
  const [month, setMonth] = useState("");
  const [notice, setNotice] = useState("");
  const matches = (item: { dealId: string }) => !dealId || dealId === item.dealId;
  const rows = data.rows.filter(matches);
  const drafts = data.drafts.filter(matches);
  const review = data.review.filter(matches);
  const shown = rows.filter(row => (!status || row.status === status) &&
    row.deliveries.some(d => (!channel || channel === d.channel) && d.day.startsWith(month)) &&
    matchesSalesSearch(q, [row.customer, row.reference, row.name]));
  function clear() {
    setQ(""); setChannel(""); setStatus(""); setMonth("");
  }
  function open(form: Entry) {
    setNotice("");
    setEntry(form);
    window.scrollTo({ top: 0 });
  }

  return <div className="space-y-5">
    <header className="flex flex-wrap items-center justify-between gap-3">
      <h1 className="large-title">Offertes</h1>
      <div className="flex flex-wrap gap-2 max-[410px]:w-full max-[410px]:flex-col-reverse">
        <button type="button" className="btn-ghost" onClick={() => open({ external: true, initial: { dealId } })}>Verzending registreren</button>
        <button type="button" className="btn-primary" onClick={() => open({ external: false, initial: { dealId } })}>+ Nieuwe offerte</button>
      </div>
    </header>
    {dealId && <div className="flex flex-wrap gap-3 text-sm">
      <strong>{data.clients.find(c => c.dealId === dealId)?.customer}</strong>
      <Link className="text-accent" href="/offertes">Alle klanten →</Link>
    </div>}
    {entry && <OfferEntry key={String(entry.external) + entry.initial?.dealId} {...entry} clients={data.clients} today={today}
      onClose={() => setEntry(undefined)} onSaved={() => { setEntry(undefined); setView("sent"); clear(); setNotice("Offerte geregistreerd."); }} />}
    {notice && <p role="status" className="text-sm font-medium text-ok">{notice}</p>}
    <OfferDashboard rows={view === "sent" ? shown : rows} income={data.income} />
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div className="segmented max-sm:grid max-sm:w-full max-sm:grid-cols-[1fr_1fr_1.25fr]" role="group" aria-label="Offerteoverzicht">
        {([["sent", "Verstuurd", rows.length], ["drafts", "Concepten", drafts.length], ["review", "Te controleren", review.length]] as const)
          .map(([id, label, count]) => <button type="button" key={id} className="segment max-sm:flex-col max-sm:gap-0.5 max-sm:px-0 max-sm:text-xs"
            aria-current={view === id ? "page" : undefined} onClick={() => { setView(id); setNotice(""); }}>
            {label} <span className="text-muted">{count}</span>
          </button>)}
      </div>
      <Link className="text-sm text-accent" href="/pricing">Prijslijsten beheren →</Link>
    </div>

    {view === "sent" && <section className="card min-w-0" aria-label="Verstuurde offertes">
      <div className="mb-4 grid min-w-0 gap-2 sm:grid-cols-2 xl:grid-cols-[minmax(0,1fr)_10rem_11rem_13rem]">
        <input className="input min-w-0" type="search" aria-label="Zoek offerte" placeholder="Klant, pakket of nummer" value={q} onChange={e => setQ(e.target.value)} />
        <select className="input min-w-0" value={channel} aria-label="Kanaal filteren" onChange={e => setChannel(e.target.value)}>
          <option value="">Alle kanalen</option>
          {Object.entries(CHANNEL_NAMES).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
        </select>
        <select className="input min-w-0" value={status} aria-label="Status filteren" onChange={e => setStatus(e.target.value)}>
          <option value="">Alle statussen</option>
          {Object.entries(OFFER_STATES).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
        </select>
        <input className="input min-w-0" aria-label="Verzendmaand" type="month" value={month} max={today.slice(0,7)} onChange={e => setMonth(e.target.value)} />
      </div>
      {(channel || status || month || q) && <button type="button" className="mb-3 text-sm text-accent" onClick={clear}>Wis filters · {shown.length} resultaten</button>}
      {shown.length > 0 && <div aria-hidden className="hidden grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)_minmax(0,1fr)_8rem_1rem] gap-2 border-b border-line pb-2 text-xs text-muted lg:grid">
        <span>Klant en verzending</span><span>Eenmalig</span><span>Per maand</span><span>Status</span>
      </div>}
      <div className="divide-y divide-line">
        {shown.map(row => <OfferRow key={row.id} row={row} today={today} onSaved={setNotice} />)}
      </div>
      {!shown.length && <p className="py-6 text-center text-sm text-muted">{rows.length ? "Geen offertes voor deze selectie." :
        "Nog geen verzending bevestigd. Registreer een eerdere offerte of open een opgeslagen concept."}</p>}
    </section>}

    {view === "drafts" && <section className="card divide-y divide-line" aria-label="Conceptoffertes">
      {drafts.map(row => <div className="flex flex-wrap items-center justify-between gap-2 py-3" key={row.id}>
        <div><h3 className="font-semibold">{row.customer}</h3>
          <p className="text-sm text-muted">{row.name} · {dateLabel(row.day)} · {formatMoney({ cents: row.setup, currency: "SRD" })} eenmalig · {formatMoney({ cents: row.monthly, currency: "SRD" })} per maand</p>
        </div>
        <Link className="btn-ghost" href={`/pipeline/${row.dealId}/offerte?concept=${row.id}`}>Concept bekijken</Link>
      </div>)}
      {!drafts.length && <p className="text-sm text-muted">Geen openstaande concepten.</p>}
    </section>}

    {view === "review" && <section className="card space-y-3" aria-label="Te controleren">
      <p className="text-sm text-muted">Controleer in e-mail of WhatsApp of de offerte is verstuurd. Bevestig de verzending bij het juiste concept of registreer een externe offerte.</p>
      <div className="divide-y divide-line">
        {review.map(row => <div className="flex flex-wrap items-center justify-between gap-3 py-3" key={row.dealId}>
          <div><Link className="font-semibold text-accent" href={dealHref(row.dealId)}>{row.customer}</Link>
            <p className="text-sm text-muted">{row.reason}{row.channel && " · " + CHANNEL_NAMES[row.channel]}{row.date && " · " + dateLabel(row.date)}</p></div>
          <div className="flex flex-wrap gap-2">
            <Link className="btn-ghost" href={`/pipeline/${row.dealId}/offerte`}>Klantoffertes</Link>
            <button type="button" className="btn-ghost" onClick={() => open({ external: true, initial: row })}>Externe offerte registreren</button>
          </div>
        </div>)}
        {!review.length && <p className="text-sm text-muted">Geen openstaande controles.</p>}
      </div>
    </section>}
  </div>;
}
