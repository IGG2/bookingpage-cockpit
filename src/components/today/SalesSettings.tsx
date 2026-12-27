"use client";
import { useState, useTransition } from "react";
import { saveDailySalesGoalsAction } from "@/data/actions";
import { DailySalesGoalsInput, type DailySalesGoals } from "@/lib/daily-sales-goals";
import { PITCH_DAILY_LIMIT } from "@/lib/booking-pitch";

const goalFields = [
  ["pitch_min", "Eerste pitches minimaal", PITCH_DAILY_LIMIT],
  ["pitch_max", "Eerste pitches maximaal", PITCH_DAILY_LIMIT],
  ["followups", "Opvolgingen per dag", 100],
  ["warm_leads", "Warme leads per dag", 100],
  ["reminder_days", "Dagen tot regulier herinneringsconcept", 30],
] as const;

export function SalesSettings({ goals, available }: { goals: DailySalesGoals; available: boolean }) {
  const [pending, start] = useTransition();
  const [status, setStatus] = useState("");
  return (
    <details className="card space-y-2">
      <summary className="cursor-pointer text-sm font-medium">Dagdoelen en opvolgtermijn aanpassen</summary>
      {available ? <form className="space-y-2" action={fd => start(async () => {
        const input = Object.fromEntries(goalFields.map(([key]) => [key, Number(fd.get(key))]));
        const parsed = DailySalesGoalsInput.safeParse(input);
        if (!parsed.success) { setStatus(parsed.error.issues[0].message); return; }
        try { await saveDailySalesGoalsAction(parsed.data); setStatus("Instellingen opgeslagen."); }
        catch { setStatus("Opslaan is mislukt. Probeer opnieuw."); }
      })}>
        <div className="grid gap-2 sm:grid-cols-2">
          {goalFields.map(([key, label, max]) => <label className="text-xs text-muted" key={key}>{label}
            <input name={key} className="input" type="number" required min={1} max={max} defaultValue={goals[key]} />
          </label>)}
        </div>
        <p className="text-xs text-muted">Cockpit gebruikt deze instellingen voor de planning en handmatige concepten. Voor de eerste pitch geldt het bestaande aparte opvolgbeleid.</p>
        <button className="btn-primary" disabled={pending}>Bewaar instellingen</button>
        <p role="status" className="text-xs">{status}</p>
      </form> : <p className="text-xs text-muted">De standaardinstellingen zijn actief. Bewerken is beschikbaar na activering van de werkruimte-instellingen.</p>}
    </details>
  );
}
