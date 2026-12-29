"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { savePricingAction } from "@/data/booking-quote-actions";
import { BOOKING_PLAN_IDS, PriceBook, type CurrentBook } from "@/lib/pricing";
import { PriceFields } from "./PriceFields";

type Client = { id: string; name: string; own: boolean };
type Option = PriceBook["options"][number];

export function PricingEditor({ clients, contactId, current, common, dealId }: {
  clients: Client[]; contactId: string | null; current: CurrentBook; common: PriceBook; dealId: string | null;
}) {
  const router = useRouter();
  const [book, setBook] = useState(current.book);
  const [reset, setReset] = useState(0);
  const [busy, start] = useTransition();
  const [feedback, setFeedback] = useState<{ message: string; error?: boolean }>();
  const client = clients.find(c => c.id === contactId);
  const dirty = JSON.stringify(book) !== JSON.stringify(current.book);
  const valid = PriceBook.safeParse(book).success;

  function edit(change: Partial<PriceBook>) {
    setFeedback(undefined);
    setBook(previous => ({ ...previous, ...change }));
  }

  function patchOption(id: string, patch: Partial<Option>) {
    edit({ options: book.options.map(option => option.id === id ? { ...option, ...patch } : option) });
  }

  function restore(value: PriceBook) {
    setBook(value);
    setReset(n => n + 1);
    setFeedback(undefined);
  }

  function save(revert = false) {
    if (busy || (!valid && !revert)) return;
    start(async () => {
      const result = await savePricingAction({ contactId, version: current.version, book: revert ? null : book })
        .catch(() => ({ error: "Verbinding verbroken. Probeer het opnieuw." }));
      if (result.error) return setFeedback({ message: result.error, error: true });
      if (revert) restore(common);
      setFeedback({ message: revert ? "Standaardprijzen hersteld." : "Prijzen opgeslagen voor nieuwe offertes." });
    });
  }

  return <form className="space-y-5" onSubmit={event => { event.preventDefault(); save(); }}>
    <header className="flex flex-wrap items-center justify-between gap-3">
      <h1 className="large-title">Pricing</h1>
      <Link href={dealId ? `/pipeline/${dealId}/offerte` : "/offertes"} className="btn-ghost">
        {dealId ? "Offerte opstellen" : "Naar offertes"} →
      </Link>
    </header>

    <div className="card grid items-center gap-3 lg:grid-cols-[minmax(0,2fr)_3fr] lg:gap-6">
      <label className="min-w-0 text-sm font-medium">Prijslijst
        <select className="input mt-1" disabled={busy} value={contactId ?? ""} onChange={event => {
          if (dirty && !confirm("Wijzigingen verwerpen en een andere prijslijst openen?")) return;
          const id = event.target.value;
          start(() => router.push(id ? "/pricing?klant=" + id : "/pricing"));
        }}>
          <option value="">Standaard voor alle klanten</option>
          {clients.map(c => <option key={c.id} value={c.id}>{c.name}{c.own && " · eigen prijzen"}</option>)}
        </select>
      </label>
      <div className="min-w-0 text-sm">
        <p className="font-semibold">{client ? current.individual ? "Eigen klantprijzen" : "Klant gebruikt standaardprijzen" : "Standaardprijzen in SRD"}</p>
        <p className="mt-1 break-words text-muted">{client
          ? `Opslaan maakt een aparte prijslijst in SRD voor ${client.name}. Deze volgt latere standaardwijzigingen pas na herstel.`
          : "Nieuwe offertes gebruiken deze prijzen, behalve bij klanten met een eigen prijslijst. Opgeslagen offertes houden hun oorspronkelijke bedragen."}</p>
        {current.individual && <button type="button" className="mt-2 text-accent hover:underline" disabled={busy}
          onClick={() => { if (confirm("De eigen prijslijst vervangen door de huidige en toekomstige standaardprijzen?")) save(true); }}>
          Standaardprijzen herstellen
        </button>}
      </div>
    </div>

    <fieldset key={reset} disabled={busy} className="min-w-0 space-y-5">
      <section aria-labelledby="pricing-plans">
        <h2 id="pricing-plans" className="card-title">Pakketten</h2>
        <div className="grid gap-3 lg:grid-cols-2">
          {BOOKING_PLAN_IDS.map(id => {
            const plan = book.plans[id];
            const change = (patch: Partial<typeof plan>) => edit({ plans: { ...book.plans, [id]: { ...plan, ...patch } } });
            return <fieldset key={id} aria-label={plan.name} className="card min-w-0 space-y-3">
              <div className="grid grid-cols-[minmax(0,1fr)_5.5rem] gap-3">
                <label className="text-xs font-medium text-muted">Pakketnaam
                  <input className="input mt-1 font-semibold" required maxLength={80} value={plan.name} onChange={e => change({ name: e.target.value })} />
                </label>
                <label className="text-xs font-medium text-muted">Agenda’s
                  <input className="input mt-1" type="number" required min="1" max="100" step="1" value={Number.isFinite(plan.calendars) ? plan.calendars : ""}
                    onChange={e => change({ calendars: e.target.valueAsNumber })} />
                </label>
              </div>
              <PriceFields value={plan} onChange={change} />
              <div className="flex flex-wrap gap-x-5 gap-y-1 border-t border-line pt-2 text-sm">
                <label className="flex min-h-9 items-center gap-2"><input className="size-4" type="checkbox" checked={plan.income}
                  onChange={e => change({ income: e.target.checked })} />Omzetdashboard</label>
                <label className="flex min-h-9 items-center gap-2"><input className="size-4" type="checkbox" checked={plan.reminders}
                  onChange={e => change({ reminders: e.target.checked })} />WhatsApp-herinneringen</label>
              </div>
            </fieldset>;
          })}
        </div>
      </section>
      <section aria-labelledby="rate-options" className="card">
        <h2 id="rate-options" className="card-title">Extra’s en opties</h2>
        <div className="divide-y divide-line">
          {(["calendar", "reminders"] as const).map(id => {
            const row = book.extras[id];
            const change = (patch: Partial<typeof row>) => edit({ extras: { ...book.extras, [id]: { ...row, ...patch } } });
            return <fieldset key={id} aria-label={row.name} className="grid min-w-0 items-end gap-3 py-3 lg:grid-cols-2">
              <label className="text-xs font-medium text-muted">{id === "calendar" ? "Per extra agenda" : "Herinneringen buiten pakket"}
                <input className="input mt-1" required maxLength={80} value={row.name} onChange={e => change({ name: e.target.value })} />
              </label>
              <PriceFields value={row} onChange={change} />
            </fieldset>;
          })}
          {book.options.map(item => <fieldset key={item.id} aria-label={item.name || "Nieuwe optie"} className="min-w-0 space-y-2 py-3">
            <div className="grid min-w-0 items-end gap-3 lg:grid-cols-2">
              <label className="text-xs font-medium text-muted">Naam optie
                <input className="input mt-1" required maxLength={80} placeholder="Bijv. extra correctieronde"
                  value={item.name} onChange={e => patchOption(item.id, { name: e.target.value })} />
              </label>
              {item.onRequest ? <p className="pb-2 text-sm text-muted">Op aanvraag · buiten het offertetotaal</p> :
                <PriceFields value={item} onChange={patch => patchOption(item.id, patch)} />}
            </div>
            <div className="flex flex-wrap gap-x-5 text-sm">
              <label className="flex min-h-9 items-center gap-2"><input type="checkbox" className="size-4" checked={item.active}
                onChange={e => patchOption(item.id, { active: e.target.checked })} />Beschikbaar</label>
              <label className="flex min-h-9 items-center gap-2"><input type="checkbox" className="size-4" checked={item.onRequest}
                onChange={e => patchOption(item.id, { onRequest: e.target.checked })} />Op aanvraag</label>
              {!current.book.options.some(existing => existing.id === item.id) && <button type="button" className="text-danger"
                onClick={() => edit({ options: book.options.filter(other => other.id !== item.id) })}>Verwijder optie</button>}
            </div>
          </fieldset>)}
        </div>
        <button type="button" className="btn-ghost" disabled={book.options.length >= 40} onClick={() =>
          edit({ options: [...book.options, { id: crypto.randomUUID(), name: "", active: true, setup: 0, monthly: 0, onRequest: false }] })}>
          + Optie toevoegen
        </button>
      </section>
    </fieldset>
    <div className={`${dirty ? "sticky bottom-[calc(4rem+env(safe-area-inset-bottom))] md:bottom-4" : ""} z-10 flex flex-wrap items-center justify-end gap-2 rounded-2xl border border-line bg-white/95 p-3 shadow-md backdrop-blur-md`}>
      {!valid ? <p role="alert" className="mr-auto text-sm text-danger">Controleer namen, bedragen en aantallen. Gebruik unieke namen en maximaal twee decimalen.</p> :
        feedback ? <p role={feedback.error ? "alert" : "status"} className={`mr-auto text-sm ${feedback.error ? "text-danger" : "text-ok"}`}>{feedback.message}</p> :
        <p className="mr-auto text-sm text-muted">{client?.name ?? "Standaard"} · SRD</p>}
      {dirty && <button className="btn-ghost" type="button" disabled={busy} onClick={() => restore(current.book)}>Annuleren</button>}
      <button className="btn-primary" type="submit" disabled={!dirty || !valid || busy}>{busy ? "Bezig…" : "Prijzen opslaan"}</button>
    </div>
  </form>;
}
