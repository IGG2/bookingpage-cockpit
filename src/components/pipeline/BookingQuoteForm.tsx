"use client";

import Link from "next/link";
import { DeliveryForm } from "@/components/quotes/DeliveryForm";
import { PriceFields } from "@/components/quotes/PriceFields";
import { mailtoLink } from "@/lib/contact-plan";
import { whatsappLink } from "@/lib/whatsapp";
import type { CurrentBook } from "@/lib/pricing";
import { useRef, useState, useTransition } from "react";
import { saveBookingQuoteAction } from "@/data/booking-quote-actions";
import {
  BOOKING_PLAN_IDS, BookingQuoteSelection, type BookingDraft,
  bookingQuoteText, DEFAULT_BOOKING_QUOTE, priceBookingQuote, srd,
} from "@/lib/booking-quotes";
import { formatInTimeZone } from "date-fns-tz";
import { TZ } from "@/lib/today";

type Props = {
  dealId: string; customer: string; contactId: string; drafts: BookingDraft[]; pricing: CurrentBook;
  channels: { phone: string | null; email: string | null }; today: string; sentDrafts: string[]; draftId?: string;
};

export function BookingQuoteForm({ dealId, customer, contactId, drafts, pricing, channels, today, sentDrafts, draftId }: Props) {
  const { plans, options, extras } = pricing.book;

  function atCurrentRates(selection: BookingQuoteSelection) {
    return { ...selection, agreedPrice: undefined,
      custom: selection.custom.filter(id => options.some(row => row.id === id && row.active)) };
  }

  const [input, setInput] = useState<BookingQuoteSelection>(() => atCurrentRates(drafts[0]?.selection ?? DEFAULT_BOOKING_QUOTE));
  const [selected, setSelected] = useState(draftId);
  const archive = drafts.find(row => row.id === selected);
  const sent = archive && sentDrafts.includes(archive.id);
  const [feedback, setFeedback] = useState<{ message: string; error?: boolean }>();
  const [pending, start] = useTransition();
  const request = useRef<{ selection: string; id: string } | null>(null);
  const parsed = BookingQuoteSelection.safeParse(input);
  let quote: ReturnType<typeof priceBookingQuote> | undefined;
  let text: string | undefined;
  if (parsed.success) {
    try {
      quote = priceBookingQuote(parsed.data, pricing.book);
      text = bookingQuoteText(customer, parsed.data, pricing.book);
    } catch {
      quote = undefined;
    }
  }
  const preview = archive?.text ?? text;
  const message = "Offerte Bookingpage.sr\n\n" + (preview ?? "");
  function edit(patch: Partial<BookingQuoteSelection>) {
    setInput(previous => ({ ...previous, agreedPrice: undefined, ...patch }));
    setSelected(undefined);
    setFeedback(undefined);
  }

  function save() {
    if (!parsed.success || pending || !quote) return;
    const selection = JSON.stringify([pricing.version, parsed.data]);
    if (request.current?.selection !== selection) request.current = { selection, id: crypto.randomUUID() };
    const id = request.current.id;
    start(async () => {
      try {
        const result = await saveBookingQuoteAction({ id, dealId, selection: parsed.data, version: pricing.version });
        if (result.ok) {
          request.current = null;
          setSelected(result.id);
        }
        setFeedback(result.ok ? { message: "Concept opgeslagen bij deze klant." } : { message: result.error, error: true });
      } catch {
        setFeedback({ message: "Verbinding verbroken. Probeer opnieuw op te slaan.", error: true });
      }
    });
  }

  async function copy() {
    if (!preview) return;
    try {
      await navigator.clipboard.writeText(message);
      setFeedback({ message: "Offerte gekopieerd." });
    } catch {
      setFeedback({ message: "Kopiëren is niet gelukt. Selecteer de tekst in de voorvertoning om die te kopiëren.", error: true });
    }
  }

  return <>
    <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
      <Link className="text-accent" href={`/pricing?klant=${contactId}`}>{pricing.individual ? "Eigen klantprijzen" : "Standaardprijzen"} · Aanpassen →</Link>
      <Link href={`/offertes?deal=${dealId}`} className="text-accent">Verstuurde offertes →</Link>
    </div>
    <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
      <form className="card min-w-0 space-y-4" onSubmit={event => { event.preventDefault(); save(); }}>
        {archive ? <div className="space-y-4">
          <div>
            <h2 className="text-lg font-semibold [overflow-wrap:anywhere]">{archive.snapshot.name}</h2>
            <p className="text-sm text-muted">Opgeslagen op {formatInTimeZone(new Date(archive.createdAt), TZ, "dd-MM-yyyy HH:mm")}</p>
          </div>
          <dl className="space-y-2">
            <div className="flex flex-wrap justify-between gap-x-3"><dt>Eenmalig</dt><dd className="font-semibold tabular-nums" data-testid="quote-setup">{srd(archive.snapshot.setup)}</dd></div>
            <div className="flex flex-wrap justify-between gap-x-3"><dt>Per maand</dt><dd className="font-semibold tabular-nums" data-testid="quote-monthly">{srd(archive.snapshot.monthly)}</dd></div>
          </dl>
          <p className="text-sm text-muted">Deze versie houdt de afgesproken bedragen. Een nieuw concept gebruikt de actuele prijslijst van de klant.</p>
          <button className="btn-ghost" type="button" onClick={() => edit(atCurrentRates(archive.selection))}>Nieuw concept met actuele prijzen</button>
        </div> : <>
        <fieldset disabled={pending} className="min-w-0 space-y-4">
          <legend className="mb-3 text-lg font-semibold">Pakket en extra’s</legend>
          <div>
            <label htmlFor="quote-plan" className="block text-sm font-medium">Pakket</label>
            <select id="quote-plan" className="input mt-1" value={input.plan} onChange={event => edit({ plan: event.target.value as BookingQuoteSelection["plan"] })}>
              {BOOKING_PLAN_IDS.map(key => <option key={key} value={key}>{plans[key].name} · {srd(plans[key].monthly)} per maand</option>)}
            </select>
          </div>
          <div>
            <label htmlFor="quote-extra-calendars" className="block text-sm font-medium">Aantal extra agenda’s</label>
            <input id="quote-extra-calendars" aria-describedby="quote-calendar-price" className="input mt-1 w-full" type="number" min={0} max={100} step={1} required value={Number.isFinite(input.extraCalendars) ? input.extraCalendars : ""}
              onChange={event => edit({ extraCalendars: event.target.valueAsNumber })} />
            <span id="quote-calendar-price" className="mt-1 block text-xs text-muted">{srd(extras.calendar.setup)} inrichting en {srd(extras.calendar.monthly)} per maand · {extras.calendar.name}.</span>
          </div>
          {plans[input.plan].reminders ? <p className="rounded-xl bg-bg p-3 text-sm">WhatsApp-herinneringen zijn inbegrepen na activering.</p> :
            <label className="flex min-h-10 items-start gap-3 rounded-xl bg-bg p-3 text-sm">
              <input className="mt-0.5 size-4" type="checkbox" checked={input.reminders} onChange={event => edit({ reminders: event.target.checked })} />
              <span>{extras.reminders.name}<span className="mt-1 block text-xs text-muted">{srd(extras.reminders.setup)} inrichting en {srd(extras.reminders.monthly)} per maand. Eventuele berichtkosten apart.</span></span>
            </label>}
          <fieldset className="space-y-1">
            <legend className="mb-1 text-sm font-medium">Opties en maatwerk</legend>
            {options.filter(row => row.active).map(row => <label key={row.id} className="flex min-h-10 items-center gap-2 text-sm">
              <input className="size-4 shrink-0" aria-label={row.name} type="checkbox" checked={input.custom.includes(row.id)}
                onChange={event => edit({ custom: event.target.checked ? [...input.custom, row.id] : input.custom.filter(item => item !== row.id) })} />
              <span className="break-words">{row.name}<span className="block text-xs text-muted">
                {row.onRequest ? "Op aanvraag" : `${srd(row.setup)} eenmalig · ${srd(row.monthly)} per maand`}
              </span></span>
            </label>)}
          </fieldset>
          <div className="space-y-2 rounded-xl bg-bg p-3">
            <label className="flex items-center gap-2 text-sm font-medium">
              <input className="size-4" type="checkbox" checked={!!input.agreedPrice} disabled={!quote && !input.agreedPrice}
                onChange={e => edit({ agreedPrice: e.target.checked && quote ? { setup: quote.setup, monthly: quote.monthly } : undefined })} />
              Afwijkende totaalprijs voor deze offerte
            </label>
            {input.agreedPrice && <>
              <PriceFields value={input.agreedPrice} onChange={patch => edit({ agreedPrice: { ...input.agreedPrice!, ...patch } })} />
              <p className="text-xs text-muted">Een andere pakketkeuze of optie herstelt de berekende prijzen.</p>
            </>}
          </div>
          <label className="block text-sm font-medium">Bijzonderheden
            <textarea className="input mt-1 w-full" rows={2} maxLength={500} value={input.notes} onChange={event => edit({ notes: event.target.value, agreedPrice: input.agreedPrice })} />
          </label>
        </fieldset>
        <button className="btn-primary min-h-10" type="submit" disabled={!quote || pending}>{pending ? "Concept opslaan…" : "Concept opslaan"}</button>
        </>}
        {feedback && <p role={feedback.error ? "alert" : "status"} className={feedback.error ? "text-sm text-danger" : "text-sm text-muted"}>{feedback.message}</p>}
      </form>

      <section className="card min-w-0 space-y-4" aria-labelledby="booking-quote-preview-heading">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 id="booking-quote-preview-heading" className="text-lg font-semibold">Voorvertoning</h2>
          <span className="pill">{sent ? "Verstuurd" : archive ? "Opgeslagen concept" : "Concept"}</span>
        </div>
        {quote && !archive && <dl className="grid grid-cols-2 gap-2">
          <div className="rounded-xl bg-bg p-3"><dt className="text-xs text-muted">Eenmalige inrichting</dt><dd className="mt-1 font-semibold" data-testid="quote-setup">{srd(quote.setup)}</dd></div>
          <div className="rounded-xl bg-bg p-3"><dt className="text-xs text-muted">Per maand</dt><dd className="mt-1 font-semibold" data-testid="quote-monthly">{srd(quote.monthly)}</dd></div>
        </dl>}
        {preview ? <article id="booking-quote-print" className="min-w-0 space-y-3">
          <h3 className="text-sm font-semibold">Offerte Bookingpage.sr</h3>
          <p className="whitespace-pre-wrap break-words text-sm leading-relaxed">{preview}</p>
        </article> : <p className="text-sm text-muted">Controleer de extra agenda’s en de ingevulde prijzen.</p>}
        <div className="flex flex-wrap gap-2">
          {archive && channels.phone && <a href={whatsappLink(channels.phone, message)} target="_blank" rel="noopener noreferrer" className="btn-ghost">Open WhatsApp</a>}
          {archive && channels.email && <a href={mailtoLink(channels.email, "Offerte Bookingpage.sr", message)} className="btn-ghost">Open e-mail</a>}
          <button className="btn-ghost" type="button" disabled={!preview} onClick={copy}>Kopieer offerte</button>
          <button className="btn-ghost" type="button" disabled={!preview} onClick={() => window.print()}>Afdrukken / PDF</button>
        </div>
        {archive && !sent ? <div className="space-y-3 border-t border-line pt-3">
          <h3 className="font-semibold">Al verstuurd?</h3>
          <p className="text-sm text-muted">Bevestig de verzending nadat je de offerte zelf hebt verstuurd.</p>
          <DeliveryForm key={archive.id} today={today} target={{ draftId: archive.id, dealId }}
            onSaved={() => setFeedback({ message: "Verzending vastgelegd in Offertes." })} />
        </div> : sent ? <Link href={`/offertes?deal=${dealId}`} className="block text-sm text-accent">Extra verzending registreren in Offertes →</Link> : <p className="text-sm text-muted">Sla het concept op om het via WhatsApp of e-mail te delen en de verzending vast te leggen.</p>}
      </section>
    </div>
    <section className="card space-y-2" aria-labelledby="booking-quote-history-heading">
      <h2 id="booking-quote-history-heading" className="text-lg font-semibold">Opgeslagen versies</h2>
      {drafts.length ? <ul className="divide-y divide-line">
        {drafts.map(draft => <li key={draft.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
          <span className="text-sm">{draft.snapshot.name} · {formatInTimeZone(new Date(draft.createdAt), TZ, "dd-MM-yyyy HH:mm")}</span>
          <button className="btn-ghost" type="button" aria-pressed={archive?.id === draft.id} onClick={() => { setSelected(draft.id); setInput(atCurrentRates(draft.selection)); setFeedback(undefined); }}>{sentDrafts.includes(draft.id) ? "Bekijk verstuurde offerte" : "Bekijk concept"}</button>
        </li>)}
      </ul> : <p className="text-sm text-muted">Er staat nog geen conceptofferte bij deze deal.</p>}
    </section>
  </>;
}
