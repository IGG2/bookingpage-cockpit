"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { refineDayPlanAction } from "@/data/day-assistant-actions";
import type { AssistantItem, DayBudget } from "@/lib/day-assistant";

export function AssistantAdvice({ budget, day, items }: {
  budget: DayBudget; day: string; items: Pick<AssistantItem, "id" | "title" | "href">[];
}) {
  const [pending, start] = useTransition();
  const [advice, setAdvice] = useState<{ nummer: number; aanpak: string }[]>([]);
  const [error, setError] = useState("");

  function refine() {
    setError("");
    start(async () => {
      try {
        const result = await refineDayPlanAction(budget);
        if (!result.ok) {
          setError(result.error);
          return;
        }
        if (result.day !== day || result.ids.join() !== items.map(item => item.id).join()) {
          setError("Je planning is gewijzigd. Herlaad deze pagina en probeer opnieuw.");
          return;
        }
        setAdvice(result.advice);
      } catch {
        setError("Het AI-advies is tijdelijk niet beschikbaar.");
      }
    });
  }

  return (
    <section className="card space-y-3" aria-labelledby="assistentrichtlijnen">
      <h2 id="assistentrichtlijnen" className="card-title mb-0">AI-advies per actie</h2>
      <p className="text-sm text-muted">OpenAI krijgt alleen actienummers, taaksoort, urgentie, prioriteit en tijdsinschattingen.</p>
      <button type="button" className="btn-primary" onClick={refine} disabled={pending}>
        {pending ? "Advies voorbereiden…" : "Maak een aanpak met AI"}
      </button>
      {error && <p role="alert" className="text-sm text-danger">{error}</p>}
      {advice.length > 0 && <div aria-live="polite">
        <ol className="divide-y divide-line">
          {advice.map(entry => {
            const item = items[entry.nummer - 1];
            return <li key={item.id} className="space-y-1 py-2">
              <Link href={item.href} className="break-words font-medium text-accent hover:underline">{item.title}</Link>
              <p className="break-words text-sm">{entry.aanpak}</p>
            </li>;
          })}
        </ol>
      </div>}
    </section>
  );
}
