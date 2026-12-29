"use client";

import { useState, useTransition } from "react";
import { recordOfferAction } from "@/data/booking-quote-actions";
import type { OfferChange } from "@/data/offers";
import { CHANNEL_NAMES, type Delivery } from "@/lib/offers";

export function DeliveryFields({ today, defaults }: { today: string; defaults?: Partial<Delivery> }) {
  return <div className="grid min-w-0 gap-3 sm:grid-cols-2">
    <label className="min-w-0 text-sm">Verstuurd via
      <select className="input mt-1" name="channel" required defaultValue={defaults?.channel ?? ""}>
        <option value="" disabled>Kies kanaal</option>
        {Object.entries(CHANNEL_NAMES).map(([key, name]) => <option key={key} value={key}>{name}</option>)}
      </select>
    </label>
    <label className="min-w-0 text-sm">Verzenddatum
      <input className="input mt-1 min-w-0" name="day" required type="date" max={today} defaultValue={defaults?.day ?? today} />
    </label>
  </div>;
}

export function deliveryFrom(form: FormData): Delivery {
  return { channel: form.get("channel") as Delivery["channel"], day: String(form.get("day")) };
}

export function useOfferChange() {
  const [pending, start] = useTransition();
  const [error, setError] = useState("");
  function submit(input: OfferChange, saved: () => void) {
    if (pending) return;
    setError("");
    start(async () => {
      try {
        const result = await recordOfferAction(input);
        if (result.error) setError(result.error);
        else saved();
      } catch {
        setError("Geen verbinding. Controleer de registratie en probeer het opnieuw.");
      }
    });
  }
  return { pending, submit, error };
}

type Target = { draftId: string; dealId: string } | { id: string };
export function DeliveryForm({ today, target, onSaved }: { today: string; target: Target; onSaved: () => void }) {
  const { pending, submit, error } = useOfferChange();
  return <form className="space-y-3" onSubmit={event => {
    event.preventDefault();
    const delivery = deliveryFrom(new FormData(event.currentTarget));
    submit("id" in target ? { kind: "resend", ...target, delivery } : { kind: "draft", ...target, delivery }, onSaved);
  }}>
    <DeliveryFields today={today} />
    {error && <p className="text-sm text-danger" role="alert">{error}</p>}
    <button type="submit" disabled={pending} className="btn-primary">{pending ? "Bezig…" : "Verzending bevestigen"}</button>
  </form>;
}
