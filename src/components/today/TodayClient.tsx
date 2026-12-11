"use client";
import { useOptimistic, useRef, useState, useTransition } from "react";
import { addNoteAction, createGoalAction, setGoalCurrentAction, setRoutineAction } from "@/data/actions";

const DAYS = ["Ma", "Di", "Wo", "Do", "Vr", "Za", "Zo"];

export function WeekRhythm({ week, today, done }: { week: string[]; today: string; done: string[] }) {
  const [, start] = useTransition();
  const [set, toggle] = useOptimistic(new Set(done), (s, day: string) => { const n = new Set(s); if (n.has(day)) n.delete(day); else n.add(day); return n; });
  return (
    <div className="flex justify-between gap-1">
      {week.map((day, i) => {
        const on = set.has(day), isToday = day === today, future = day > today;
        return (
          <div key={day} className="flex flex-col items-center gap-1 text-xs text-muted">
            <span className={isToday ? "text-gold font-semibold" : ""}>{DAYS[i]}</span>
            <button disabled={future} aria-pressed={on} aria-label={isToday ? "Vandaag afvinken" : `${DAYS[i]} afvinken`}
              onClick={() => start(async () => { toggle(day); await setRoutineAction(day, !on); })}
              className={`size-8 rounded-full grid place-items-center text-sm transition
                ${on ? "bg-navy text-white" : "bg-bg"} ${isToday ? "ring-2 ring-gold" : ""} ${future ? "opacity-40" : "hover:ring-2 hover:ring-navy/30"}`}>
              {on ? "✓" : day.slice(8)}
            </button>
          </div>
        );
      })}
    </div>
  );
}

export function QuickNote() {
  const ref = useRef<HTMLFormElement>(null);
  const [pending, start] = useTransition();
  return (
    <form ref={ref} action={(fd) => start(async () => { const body = String(fd.get("body") ?? "").trim(); if (body) { await addNoteAction({ body }); ref.current?.reset(); } })}>
      <input name="body" aria-label="Leg iets vast" disabled={pending} placeholder="Leg iets vast: een beslissing, klantfeit of idee ↵" className="input bg-bg" />
    </form>
  );
}

export function GoalStep({ id, current }: { id: string; current: number }) {
  const [, start] = useTransition();
  return <button className="btn-ghost py-0! px-2! text-xs" aria-label="Plus één" onClick={() => start(() => setGoalCurrentAction(id, current + 1))}>+1</button>;
}

export function AddGoal({ defaultDeadline }: { defaultDeadline: string }) {
  const [open, setOpen] = useState(false);
  const [pending, start] = useTransition();
  return (
    <>
      <button className="text-xs text-gold font-medium" onClick={() => setOpen(true)}>Doel toevoegen</button>
      {open && (
        <div className="fixed inset-0 z-30 bg-navy/40 grid items-end md:place-items-center" onClick={() => setOpen(false)}>
          <form onClick={(e) => e.stopPropagation()} className="card rounded-b-none md:rounded-2xl w-full md:max-w-md space-y-3"
            action={(fd) => start(async () => {
              const s = (k: string) => String(fd.get(k) ?? "");
              await createGoalAction({ title: s("title"), target: Number(s("target")), current: Number(s("current") || 0), deadline: s("deadline") });
              setOpen(false);
            })}>
            <h2 className="font-semibold">Nieuw doel</h2>
            <input name="title" required aria-label="Doel" placeholder="Bijv. Nieuwe klanten, Volgers Instagram, Omzet" className="input" />
            <p className="text-xs text-muted">Tip: noem een doel “Omzet” (bedrag in SRD) om het op de omzetkaart te zien.</p>
            <div className="grid grid-cols-2 gap-2">
              <input name="target" required type="number" min={1} aria-label="Streefwaarde" placeholder="Streefwaarde" className="input" />
              <input name="current" type="number" min={0} aria-label="Nu" placeholder="Nu" className="input" />
            </div>
            <label className="block text-sm">Deadline<input name="deadline" type="date" required defaultValue={defaultDeadline} className="input mt-1" /></label>
            <div className="flex gap-2 justify-end">
              <button type="button" className="btn-ghost" onClick={() => setOpen(false)}>Annuleren</button>
              <button className="btn-primary" disabled={pending}>Opslaan</button>
            </div>
          </form>
        </div>
      )}
    </>
  );
}
