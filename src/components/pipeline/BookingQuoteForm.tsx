"use client";

import { useRef, useState, useTransition } from "react";
import { saveBookingQuoteAction } from "@/data/booking-quote-actions";
import {
  BOOKING_CUSTOM, BOOKING_CUSTOM_IDS, BOOKING_EXTRAS, BOOKING_PLANS, BOOKING_PLAN_IDS, BookingQuoteSelection,
  bookingQuoteText, DEFAULT_BOOKING_QUOTE, priceBookingQuote, srd,
} from "@/lib/booking-quotes";
import { formatInTimeZone } from "date-fns-tz";
import { TZ } from "@/lib/today";

type Draft = { id: string; createdAt: string; selection: BookingQuoteSelection; text: string };

export function BookingQuoteForm({ dealId, customer, drafts }: { dealId: string; customer: string; drafts: Draft[] }) {
  const [input, setInput] = useState<BookingQuoteSelection>(drafts[0]?.selection ?? DEFAULT_BOOKING_QUOTE);
  const [archive, setArchive] = useState<Draft | null>(null);
  const [feedback, setFeedback] = useState<{ message: string; error?: boolean }>();
  const [pending, start] = useTransition();
  const request = useRef<{ selection: string; id: string } | null>(null);
  const parsed = BookingQuoteSelection.safeParse(input);
  const quote = parsed.success ? priceBookingQuote(parsed.data) : null;
  const text = parsed.success ? bookingQuoteText(customer, parsed.data) : null;
  const preview = archive?.text ?? text;

  function edit(patch: Partial<BookingQuoteSelection>) {
    setInput(previous => ({ ...previous, ...patch }));
    setArchive(null);
    setFeedback(undefined);
  }

  function save() {
    if (!parsed.success || pending) return;
    const selection = JSON.stringify(parsed.data);
    if (request.current?.selection !== selection) request.current = { selection, id: crypto.randomUUID() };
    const id = request.current.id;
    start(async () => {
      try {
        const result = await saveBookingQuoteAction({ id, dealId, selection: parsed.data });
        setFeedback(result.ok ? { message: "Concept opgeslagen bij deze klant." } : { message: result.error, error: true });
      } catch {
        setFeedback({ message: "Verbinding verbroken. Probeer opnieuw op te slaan.", error: true });
      }
    });
  }

  async function copy() {
    if (!preview) return;
    try {
      await navigator.clipboard.writeText(`Offerte Bookingpage.sr\n\n${preview}`);
      setFeedback({ message: "Offerte gekopieerd." });
    } catch {
      setFeedback({ message: "Kopiëren is niet gelukt. Selecteer de tekst in de voorvertoning om die te kopiëren.", error: true });
    }
  }

  return <>
    <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
      <form className="card min-w-0 space-y-4" onSubmit={event => { event.preventDefault(); save(); }}>
        <fieldset disabled={pending} className="min-w-0 space-y-4">
          <legend className="mb-3 text-lg font-semibold">Pakket en extra’s</legend>
          <div>
            <label htmlFor="quote-plan" className="block text-sm font-medium">Pakket</label>
            <select id="quote-plan" className="input mt-1" value={input.plan} onChange={event => edit({ plan: event.target.value as BookingQuoteSelection["plan"] })}>
              {BOOKING_PLAN_IDS.map(key => <option key={key} value={key}>{BOOKING_PLANS[key].name} · {srd(BOOKING_PLANS[key].monthly)} per maand</option>)}
            </select>
          </div>
          <div>
            <label htmlFor="quote-extra-calendars" className="block text-sm font-medium">Aantal extra agenda’s</label>
            <input id="quote-extra-calendars" aria-describedby="quote-calendar-price" className="input mt-1 w-full" type="number" min={0} max={100} step={1} required value={Number.isFinite(input.extraCalendars) ? input.extraCalendars : ""}
              onChange={event => edit({ extraCalendars: event.target.valueAsNumber })} />
            <span id="quote-calendar-price" className="mt-1 block text-xs text-muted">{srd(BOOKING_EXTRAS.calendar.setup)} inrichting en {srd(BOOKING_EXTRAS.calendar.monthly)} per maand per agenda.</span>
          </div>
          {BOOKING_PLANS[input.plan].reminders ? <p className="rounded-xl bg-bg p-3 text-sm">WhatsApp-herinneringen zijn inbegrepen na activering.</p> :
            <label className="flex min-h-10 items-start gap-3 rounded-xl bg-bg p-3 text-sm">
              <input className="mt-0.5 size-4" type="checkbox" checked={input.reminders} onChange={event => edit({ reminders: event.target.checked })} />
              <span>Automatische WhatsApp-herinneringen<span className="mt-1 block text-xs text-muted">{srd(BOOKING_EXTRAS.reminders.setup)} inrichting en {srd(BOOKING_EXTRAS.reminders.monthly)} per maand. Eventuele berichtkosten apart.</span></span>
            </label>}
          <fieldset className="space-y-1">
            <legend className="mb-1 text-sm font-medium">Maatwerk op offerte</legend>
            {BOOKING_CUSTOM_IDS.map(key => <label key={key} className="flex min-h-9 items-center gap-2 text-sm">
              <input className="size-4" type="checkbox" checked={input.custom.includes(key)} onChange={event => edit({ custom: event.target.checked ? [...input.custom, key] : input.custom.filter(item => item !== key) })} />{BOOKING_CUSTOM[key]}
            </label>)}
          </fieldset>
          <label className="block text-sm font-medium">Bijzonderheden
            <textarea className="input mt-1 w-full" rows={2} maxLength={500} value={input.notes} onChange={event => edit({ notes: event.target.value })} />
          </label>
        </fieldset>
        <button className="btn-primary min-h-10" type="submit" disabled={!parsed.success || pending || !!archive}>{pending ? "Concept opslaan…" : "Concept opslaan"}</button>
        {feedback && <p role={feedback.error ? "alert" : "status"} className={feedback.error ? "text-sm text-danger" : "text-sm text-muted"}>{feedback.message}</p>}
      </form>

      <section className="card min-w-0 space-y-4" aria-labelledby="booking-quote-preview-heading">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 id="booking-quote-preview-heading" className="text-lg font-semibold">Voorvertoning</h2>
          <span className="pill">{archive ? "Opgeslagen concept" : "Concept"}</span>
        </div>
        {archive && <button className="btn-ghost" type="button" onClick={() => edit(archive.selection)}>Open als nieuw concept</button>}
        {quote && !archive && <dl className="grid grid-cols-2 gap-2">
          <div className="rounded-xl bg-bg p-3"><dt className="text-xs text-muted">Eenmalige inrichting</dt><dd className="mt-1 font-semibold" data-testid="quote-setup">{srd(quote.setup)}</dd></div>
          <div className="rounded-xl bg-bg p-3"><dt className="text-xs text-muted">Per maand</dt><dd className="mt-1 font-semibold" data-testid="quote-monthly">{srd(quote.monthly)}</dd></div>
        </dl>}
        {preview ? <article id="booking-quote-print" className="min-w-0 space-y-3">
          <h3 className="text-sm font-semibold">Offerte Bookingpage.sr</h3>
          <p className="whitespace-pre-wrap break-words text-sm leading-relaxed">{preview}</p>
        </article> : <p className="text-sm text-muted">Vul een geldig aantal extra agenda’s in.</p>}
        <div className="flex flex-wrap gap-2">
          <button className="btn-ghost" type="button" disabled={!preview} onClick={copy}>Kopieer offerte</button>
          <button className="btn-ghost" type="button" disabled={!preview} onClick={() => window.print()}>Afdrukken / PDF</button>
        </div>
      </section>
    </div>
    <section className="card space-y-2" aria-labelledby="booking-quote-history-heading">
      <h2 id="booking-quote-history-heading" className="text-lg font-semibold">Opgeslagen concepten</h2>
      {drafts.length ? <ul className="divide-y divide-line">
        {drafts.map(draft => <li key={draft.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
          <span className="text-sm">{BOOKING_PLANS[draft.selection.plan].name} · {formatInTimeZone(new Date(draft.createdAt), TZ, "dd-MM-yyyy HH:mm")}</span>
          <button className="btn-ghost" type="button" aria-pressed={archive?.id === draft.id} onClick={() => { setArchive(draft); setFeedback(undefined); }}>Bekijk concept</button>
        </li>)}
      </ul> : <p className="text-sm text-muted">Er staat nog geen conceptofferte bij deze deal.</p>}
    </section>
  </>;
}
