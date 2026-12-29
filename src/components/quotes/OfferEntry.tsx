"use client";

import Link from "next/link";
import { useState } from "react";
import type { ToCheck } from "@/data/offers";
import type { OfferClient } from "@/lib/offers";
import { CURRENCIES, type Currency } from "@/lib/types";
import { DeliveryFields, deliveryFrom, useOfferChange } from "./DeliveryForm";
import { PriceFields } from "./PriceFields";

export function OfferEntry({ clients, today, initial, external, onClose, onSaved }: {
  clients: OfferClient[]; today: string; initial?: Partial<ToCheck>; external: boolean;
  onClose: () => void; onSaved: () => void;
}) {
  const [dealId, setDealId] = useState(initial?.dealId ?? "");
  const [currency, setCurrency] = useState<Currency>("SRD");
  const [amounts, setAmounts] = useState({ setup: 0, monthly: 0 });
  const { submit, error, pending } = useOfferChange();
  const suggested = initial?.dealId === dealId ? initial : undefined;
  return <section className="card space-y-4 border-accent/25" aria-labelledby="entry-title">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <h2 className="text-lg font-semibold" id="entry-title">{external ? "Verstuurde offerte registreren" : "Nieuwe offerte"}</h2>
      <button type="button" className="btn-ghost" disabled={pending} onClick={onClose}>Annuleren</button>
    </div>
    <div className="flex flex-wrap items-end gap-3">
      <label className="min-w-0 grow text-sm">Klant en deal
        <select className="input mt-1" disabled={pending} value={dealId} onChange={e => { setDealId(e.target.value); setAmounts({ setup: 0, monthly: 0 }); }}>
          <option value="">Kies een klant</option>
          {clients.map(row => <option key={row.dealId} value={row.dealId}>{row.description}</option>)}
        </select>
      </label>
      {!external && dealId && <Link href={`/pipeline/${dealId}/offerte`} className="btn-primary">Offerte opstellen</Link>}
      <Link href="/pipeline" className="btn-ghost">Klant toevoegen</Link>
    </div>
    {external && dealId && <form key={dealId} className="space-y-3" onSubmit={e => {
      e.preventDefault();
      const fd = new FormData(e.currentTarget);
      const field = (key: string) => String(fd.get(key) ?? "").trim();
      submit({ kind: "external", dealId, delivery: deliveryFrom(fd), document: {
        ...amounts, currency, reference: field("reference"), url: field("url") || null, text: field("text"),
      } }, onSaved);
    }}>
      <fieldset disabled={pending} className="grid min-w-0 items-start gap-3 lg:grid-cols-2">
        <label className="min-w-0 text-sm">Offertenummer of unieke naam
          <input name="reference" className="input mt-1" required maxLength={80} placeholder="Bijv. BP-2026-014" />
        </label>
        <DeliveryFields today={today} defaults={{ day: suggested?.date, channel: suggested?.channel }} />
        <div className="grid min-w-0 grid-cols-[5rem_minmax(0,1fr)] items-end gap-2">
          <label className="text-sm">Valuta
            <select className="input mt-1 px-2" value={currency} onChange={event => setCurrency(event.target.value as Currency)}>
              {CURRENCIES.map(c => <option key={c}>{c}</option>)}
            </select>
          </label>
          <PriceFields value={amounts} onChange={patch => setAmounts({ ...amounts, ...patch })} />
        </div>
        <label className="min-w-0 text-sm">Link naar offerte (optioneel)
          <input type="url" name="url" className="input mt-1" maxLength={2000} defaultValue={suggested?.url ?? ""} placeholder="https://" />
        </label>
        <label className="text-sm lg:col-span-2">Offertetekst of toelichting (optioneel)
          <textarea name="text" className="input mt-1" maxLength={6000} rows={3} />
        </label>
      </fieldset>
      {error && <p role="alert" className="text-sm text-danger">{error}</p>}
      <button className="btn-primary" disabled={pending}>{pending ? "Registreren…" : "Verzending bevestigen"}</button>
    </form>}
  </section>;
}
