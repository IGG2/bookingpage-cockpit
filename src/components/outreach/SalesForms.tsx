"use client";

import { useActionState, useState } from "react";
import { saveSalesMilestones, saveSalesQualification, saveSalesResponse } from "@/data/sales-actions";
import { SALES_OUTCOMES, SALES_OUTCOME_LABELS, type SalesOutcome } from "@/lib/sales";
import type { Contact, Deal, Touchpoint } from "@/lib/types";

function Feedback({ state }: { state: { message: string; error?: boolean } }) {
  return state.message ? <p role={state.error ? "alert" : "status"} className={state.error ? "text-xs text-danger" : "text-xs text-muted"}>{state.message}</p> : null;
}

export function QualificationForm({ contact }: { contact: Pick<Contact, "id" | "pitch" | "source_url"> }) {
  const [state, action, pending] = useActionState(saveSalesQualification, { message: "" });
  return (
    <details>
      <summary className="cursor-pointer text-accent">Aanhaakpunt en bron vastleggen</summary>
      <form action={action} className="mt-2 space-y-2">
        <input name="contact" type="hidden" value={contact.id} />
        <label className="block text-sm">Aanhaakpunt<textarea name="pitch" className="input mt-1" rows={2} required minLength={4} maxLength={400} defaultValue={contact.pitch ?? ""} /></label>
        <label className="block text-sm">Openbare bronlink<input name="source_url" className="input mt-1" type="url" required defaultValue={contact.source_url ?? ""} /></label>
        <button disabled={pending} className="btn-ghost">Bron opslaan</button>
        <Feedback state={state} />
      </form>
    </details>
  );
}

export function ResponseForm({ touch, suggestion }: { touch: Pick<Touchpoint, "id" | "sales_outcome">; suggestion?: SalesOutcome | null }) {
  const [state, action, pending] = useActionState(saveSalesResponse, { message: "" });
  const [outcome, setOutcome] = useState(touch.sales_outcome ?? "");
  return (
    <form action={action} className="flex flex-wrap items-end gap-2">
      <input name="touchpoint" type="hidden" value={touch.id} />
      <label className="block text-xs text-muted">Reactielabel
        <select name="outcome" className="input mt-1" value={outcome} onChange={e=>setOutcome(e.target.value as SalesOutcome | "")}>
          <option value="">Te beoordelen</option>
          {SALES_OUTCOMES.map((outcome) => <option key={outcome} value={outcome}>{SALES_OUTCOME_LABELS[outcome]}</option>)}
        </select>
      </label>
      {suggestion && !touch.sales_outcome && <button type="button" className="btn-ghost" onClick={()=>setOutcome(suggestion)}>Gebruik voorstel</button>}
      <button disabled={pending} className="btn-ghost">Reactie opslaan</button>
      <Feedback state={state} />
    </form>
  );
}

export function MilestoneForm({ deal }: { deal: Pick<Deal, "id" | "stage" | "demo_url" | "demo_sent_on" | "demo_booked_on" | "quote_url"> }) {
  const [state, action, pending] = useActionState(saveSalesMilestones, { message: "" });
  return (
    <details>
      <summary className="cursor-pointer text-accent">Demo en offerte bijwerken</summary>
      <form action={action} className="mt-3 space-y-2">
        <input name="deal" type="hidden" value={deal.id} />
        <label className="block text-sm">Demolink<input name="demo_url" type="url" className="input mt-1" defaultValue={deal.demo_url ?? ""} /></label>
        <div className="grid gap-2 sm:grid-cols-2">
          <label className="block text-sm">Demo gedeeld op<input name="demo_sent_on" type="date" className="input mt-1" defaultValue={deal.demo_sent_on ?? ""} /></label>
          <label className="block text-sm">Demo geboekt op<input name="demo_booked_on" type="date" className="input mt-1" defaultValue={deal.demo_booked_on ?? ""} /></label>
        </div>
        <label className="block text-sm">Offertelink<input name="quote_url" type="url" className="input mt-1" defaultValue={deal.quote_url ?? ""} /></label>
        {["nieuw", "prospect", "benaderd", "gesprek"].includes(deal.stage) &&
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="mark_demo" />Fase bijwerken naar Demo bij een gedeelde of geboekte demo</label>}
        <button disabled={pending} className="btn-primary">Dealgegevens opslaan</button>
        <Feedback state={state} />
      </form>
    </details>
  );
}
