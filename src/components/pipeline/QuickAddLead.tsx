"use client";
import { useState, useTransition } from "react";
import { quickAddLeadAction } from "@/data/actions";
import { CHANNEL_LABELS, CHANNELS, type Channel } from "@/lib/types";

/** Lead in ≤ 15 s: naam (verplicht), telefoon, kanaal. */
export function QuickAddLead({ label = "Lead toevoegen", activeSystems = false }: { label?: string; activeSystems?: boolean }) {
  const [open, setOpen] = useState(false);
  const [pending, start] = useTransition();
  const [error, setError] = useState("");

  function submit(fd: FormData) {
    setError("");
    start(async () => {
      try {
        const r = await quickAddLeadAction({ name: String(fd.get("name") ?? ""), phone: String(fd.get("phone") ?? ""), channel: fd.get("channel") as Channel, activeSystems });
        if ("duplicate" in r) return setError(`Dit nummer hoort al bij ${r.duplicate}. Zoek die kaart in de pipeline.`);
        setOpen(false);
      } catch {
        setError("Opslaan lukte niet. Is de naam ingevuld?");
      }
    });
  }

  return (
    <>
      <button className="btn-primary" onClick={() => setOpen(true)}>{label === "Lead toevoegen" && <span aria-hidden>+ </span>}{label}</button>
      {open && (
        <div className="fixed inset-0 z-30 bg-black/30 backdrop-blur-[3px] grid items-end md:place-items-center p-0 md:p-6" onClick={() => setOpen(false)}>
          <form action={submit} onClick={(e) => e.stopPropagation()} className="card rounded-b-none rounded-t-[22px] md:rounded-[22px] shadow-[0_20px_60px_rgb(0_0_0/0.18)] w-full md:max-w-md space-y-3">
            <h2 className="font-semibold">Nieuwe lead</h2>
            <label className="block text-sm">Naam<input name="name" required autoFocus className="input mt-1" /></label>
            <label className="block text-sm">Telefoon<input name="phone" type="tel" className="input mt-1" placeholder="+597 …" /></label>
            <label className="block text-sm">Kanaal
              <select name="channel" defaultValue="whatsapp" className="input mt-1">
                {CHANNELS.map((c) => <option key={c} value={c}>{CHANNEL_LABELS[c]}</option>)}
              </select>
            </label>
            {error && <p className="text-sm text-danger">{error}</p>}
            <div className="flex gap-2 justify-end">
              <button type="button" className="btn-ghost" onClick={() => setOpen(false)}>Annuleren</button>
              <button className="btn-primary" disabled={pending}>{pending ? "Opslaan…" : "Opslaan"}</button>
            </div>
          </form>
        </div>
      )}
    </>
  );
}
