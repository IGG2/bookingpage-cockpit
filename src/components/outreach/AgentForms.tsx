"use client";

import { useActionState, useState, useTransition } from "react";
import type { OutreachPurpose } from "@/lib/booking-pitch";
import { draftOutreachAction } from "@/data/openai-actions";
import { enrollOutreach } from "@/data/outreach-agent-actions";

export function EnrollLead({ leads, today, purpose, selected }: {
  leads: { id: string; name: string; warm: boolean }[]; today: string; purpose: OutreachPurpose; selected?: string;
}) {
  const [state, action, pending] = useActionState(enrollOutreach, { message: "" });
  return (
    <form action={action} className="space-y-3 text-sm">
      <input type="hidden" name="purpose" value={purpose} />
      <label className="block">Lead
        <select name="deal" required className="input mt-1" defaultValue={leads.some((d) => d.id === selected) ? selected : ""}>
          <option value="" disabled>Kies een lead</option>
          {leads.map((d) => <option key={d.id} value={d.id}>{d.name} · {d.warm ? "Warm" : "Koud"}</option>)}
        </select>
      </label>
      <label className="block">Opvolgen vanaf
        <input className="input mt-1" type="date" name="date" min={today} defaultValue={today} required />
      </label>
      {purpose === "booking_pitch" && <label className="block">Toestemming ontvangen op
        <input className="input mt-1" type="date" name="consentOn" max={today} required />
      </label>}
      <label className="block">{purpose === "booking_pitch" ? "Bron en bewijs van toestemming" : "Wanneer en hoe gaf de lead toestemming?"}
        <textarea name="consent" className="input mt-1" minLength={5} maxLength={500} required rows={2} />
      </label>
      <label className="flex items-start gap-2">
        <input type="checkbox" name="permission" className="mt-1" required />
        De lead wil via WhatsApp berichten van Bookingpage.sr over onze diensten ontvangen.
      </label>
      <button className="btn-primary" disabled={pending || leads.length === 0}>{purpose === "booking_pitch" ? "Pitch inplannen" : "Opvolging inplannen"}</button>
      {state.message && <p role={state.error ? "alert" : "status"} className={state.error ? "text-danger" : "text-muted"}>{state.message}</p>}
    </form>
  );
}

export function AgentDraft({ dealId, initial, phone, ai = true }: { dealId: string; initial: string; phone: string; ai?: boolean }) {
  const [body, setBody] = useState(initial);
  const [error, setError] = useState("");
  const [pending, start] = useTransition();

  function draft() {
    setError("");
    start(async () => {
      try {
        const result = await draftOutreachAction({ dealId, channel: "whatsapp" });
        if (result.ok) setBody(result.text);
        else setError(result.error);
      } catch {
        setError("Het AI-concept is tijdelijk niet beschikbaar.");
      }
    });
  }

  return (
    <details className="mt-2">
      <summary className="cursor-pointer text-accent">WhatsApp-concept bekijken</summary>
      <textarea aria-label="WhatsApp-concept" className="input my-2" value={body} onChange={(e) => setBody(e.target.value)} rows={4} maxLength={1000} />
      <div className="flex flex-wrap gap-2">
        {ai && <button className="btn-ghost" type="button" disabled={pending} onClick={draft}>{pending ? "Concept maken…" : "Concept maken met AI"}</button>}
        <a className="btn-ghost" href={`https://wa.me/${phone.replace(/^\+/, "")}?text=${encodeURIComponent(body.trim())}`} target="_blank" rel="noopener noreferrer">Open in WhatsApp</a>
      </div>
      <p className="text-xs text-muted mt-1">Leg een handmatig verstuurd bericht vast bij Contactmomenten.</p>
      {error && <p role="alert" className="text-xs text-danger mt-1">{error}</p>}
    </details>
  );
}
