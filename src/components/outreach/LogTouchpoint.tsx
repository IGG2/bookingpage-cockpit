"use client";
import { useState, useTransition } from "react";
import { logTouchpointAction } from "@/data/actions";
import { CHANNEL_LABELS, CHANNELS, type Channel } from "@/lib/types";

export function LogTouchpoint({ contacts, label = "Contactmoment loggen", defaultChannel, small }: {
  contacts: { id: string; name: string }[]; label?: string; defaultChannel?: Channel; small?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [pending, start] = useTransition();

  function submit(fd: FormData) {
    const s = (k: string) => String(fd.get(k) ?? "");
    start(async () => {
      await logTouchpointAction({
        contactId: s("contactId"), channel: s("channel") as Channel, direction: s("direction") as "in" | "uit",
        note: s("note"), replied: fd.get("replied") === "on", inDays: Number(s("inDays")) || undefined,
      });
      setOpen(false);
    });
  }

  if (!contacts.length) return null;
  return (
    <>
      <button type="button" className={small ? "btn-ghost w-full" : "btn-primary"} onClick={() => setOpen(true)}>{label}</button>
      {open && (
        <div className="fixed inset-0 z-30 bg-black/30 backdrop-blur-[3px] grid items-end md:place-items-center p-0 md:p-6" onClick={() => setOpen(false)}>
          <form action={submit} onClick={(e) => e.stopPropagation()} className="card rounded-b-none rounded-t-[22px] md:rounded-[22px] shadow-[0_20px_60px_rgb(0_0_0/0.18)] w-full md:max-w-md space-y-3">
            <h2 className="font-semibold">Contactmoment</h2>
            <label className="block text-sm">Contact
              <select name="contactId" className="input mt-1">{contacts.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select>
            </label>
            <div className="grid grid-cols-2 gap-2">
              <label className="block text-sm">Kanaal
                <select name="channel" defaultValue={defaultChannel} className="input mt-1">{CHANNELS.map((c) => <option key={c} value={c}>{CHANNEL_LABELS[c]}</option>)}</select>
              </label>
              <label className="block text-sm">Richting
                <select name="direction" className="input mt-1"><option value="uit">Ik stuurde</option><option value="in">Klant stuurde</option></select>
              </label>
            </div>
            <input name="note" aria-label="Notitie" placeholder="Notitie (optioneel)" className="input" />
            <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="replied" /> Er kwam reactie</label>
            <label className="block text-sm">Volgende actie over
              <select name="inDays" defaultValue="2" className="input mt-1">
                <option value="">Niet wijzigen</option>{[1, 2, 3, 5, 7, 14].map((n) => <option key={n} value={n}>{n} dag{n > 1 ? "en" : ""}</option>)}
              </select>
            </label>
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
