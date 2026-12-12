"use client";
import { useRef, useState, useTransition } from "react";
import { logContactMomentAction } from "@/data/actions";
import { FOLLOW_UP_DAYS, isOpenStage, OPEN_STAGES, plusDays, suggestNextAction, suggestStage, type MomentTarget, type OpenStage } from "@/lib/contact-moment";
export { dealTarget, type MomentTarget } from "@/lib/contact-moment";
import { localDay } from "@/lib/today";
import { CHANNEL_LABELS, CHANNELS, STAGE_LABELS, type Channel } from "@/lib/types";

const newRef = () => crypto.randomUUID();
const QUICK = [1, 2, 3, 7] as const;

/**
 * Contactmoment vastleggen. Bij een open deal bevestig je in hetzelfde venster de fase, de volgende actie en de datum;
 * alles wordt in één keer opgeslagen voor precies die deal. Eén referentie per poging: een dubbele klik of een nieuwe
 * poging na een fout levert één contactmoment op. Versturen gebeurt altijd zelf, via het gekozen kanaal.
 */
export function LogTouchpoint({ targets, label = "Contactmoment loggen", defaultChannel, small, fixedNote, defaultDirection = "uit" }: {
  targets: MomentTarget[]; label?: string; defaultChannel?: Channel; small?: boolean; fixedNote?: string; defaultDirection?: "in" | "uit";
}) {
  const [open, setOpen] = useState(false);
  if (!targets.length) return null;
  return (
    <>
      <button type="button" className={small ? "btn-ghost w-full" : "btn-primary"} onClick={() => setOpen(true)}>{label}</button>
      {open && <MomentDialog targets={targets} defaultChannel={defaultChannel} fixedNote={fixedNote} defaultDirection={defaultDirection} onClose={() => setOpen(false)} />}
    </>
  );
}

function MomentDialog({ targets, defaultChannel, fixedNote, defaultDirection, onClose }: {
  targets: MomentTarget[]; defaultChannel?: Channel; fixedNote?: string; defaultDirection: "in" | "uit"; onClose: () => void;
}) {
  const today = localDay(new Date());
  const [idx, setIdx] = useState(0);
  const target = targets[idx];
  const deal = target.deal && isOpenStage(target.deal.stage) ? target.deal : null;
  const [direction, setDirection] = useState<"in" | "uit">(defaultDirection);
  const plan = (dir: "in" | "uit", d = deal) => {
    if (!d || !isOpenStage(d.stage)) return null;
    const stage = suggestStage(d.stage as OpenStage, dir);
    return { stage, action: suggestNextAction({ stage: d.stage as OpenStage, next_action: d.next_action }, stage), date: plusDays(today, FOLLOW_UP_DAYS[stage]) };
  };
  const initial = plan(defaultDirection);
  const [stage, setStage] = useState<OpenStage | null>(initial?.stage ?? null);
  const [action, setAction] = useState(initial?.action ?? "");
  const [date, setDate] = useState(initial?.date ?? "");
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const ref = useRef(newRef());
  const busy = useRef(false);

  // Een ander contact of een andere richting geeft een nieuw voorstel (en een nieuwe poging).
  const reset = (dir: "in" | "uit", nextIdx: number) => {
    const t = targets[nextIdx];
    const d = t.deal && isOpenStage(t.deal.stage) ? t.deal : null;
    const p = plan(dir, d);
    setStage(p?.stage ?? null); setAction(p?.action ?? ""); setDate(p?.date ?? "");
    ref.current = newRef();
    setError(null);
  };

  function submit(fd: FormData) {
    if (busy.current) return; // dubbele klik: de eerste poging loopt al
    busy.current = true;
    const s = (k: string) => String(fd.get(k) ?? "");
    start(async () => {
      const r = await logContactMomentAction({
        ref: ref.current, contactId: target.contactId, dealId: deal?.id, channel: s("channel") as Channel, direction,
        note: fixedNote ?? s("note"), replied: fd.get("replied") === "on",
        ...(deal ? { stage: stage!, nextAction: action, nextActionDate: date } : {}),
      }).catch(() => ({ ok: false as const, error: "Geen verbinding; er is niets dubbel vastgelegd. Probeer het opnieuw." }));
      busy.current = false;
      if (r.ok) onClose();
      else setError(r.error); // zelfde ref blijft: opnieuw proberen legt hooguit één contactmoment vast
    });
  }

  return (
    <div className="fixed inset-0 z-30 grid items-end bg-black/30 backdrop-blur-[3px] md:place-items-center md:p-6" onClick={onClose}>
      <form action={submit} onClick={(e) => e.stopPropagation()} data-testid="contactmoment-venster"
        className="card w-full max-h-[92dvh] space-y-3 overflow-y-auto rounded-b-none pb-[max(1rem,env(safe-area-inset-bottom))] shadow-[0_20px_60px_rgb(0_0_0/0.18)] md:max-w-md md:rounded-b-[22px]">
        <h2 className="card-title">Contactmoment vastleggen</h2>
        {targets.length > 1 ? (
          <label className="block text-sm">Contact
            <select name="target" aria-label="Contact" value={idx} onChange={(e) => { const n = Number(e.target.value); setIdx(n); reset(direction, n); }} className="input mt-1">
              {targets.map((t, i) => <option key={t.contactId} value={i}>{t.name}{t.deal && isOpenStage(t.deal.stage) ? ` · ${STAGE_LABELS[t.deal.stage]}` : ""}</option>)}
            </select>
          </label>
        ) : <p className="text-sm">Contact: <strong>{target.name}</strong>{deal && <span className="text-muted"> · nu {STAGE_LABELS[deal.stage]}</span>}</p>}
        <div className="grid grid-cols-2 gap-2">
          <label className="block text-sm">Kanaal
            <select name="channel" defaultValue={defaultChannel} className="input mt-1">{CHANNELS.map((c) => <option key={c} value={c}>{CHANNEL_LABELS[c]}</option>)}</select>
          </label>
          <label className="block text-sm">Richting
            <select name="direction" value={direction} onChange={(e) => { const d = e.target.value as "in" | "uit"; setDirection(d); reset(d, idx); }} className="input mt-1">
              <option value="uit">Ik stuurde</option><option value="in">Klant stuurde</option>
            </select>
          </label>
        </div>
        {fixedNote ? <p className="text-xs text-muted">Notitie: {fixedNote}</p> : <input name="note" aria-label="Notitie" placeholder="Notitie (optioneel)" maxLength={1000} className="input" />}
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="replied" /> Er kwam reactie</label>
        {deal && target.deal?.outreach_note && <p className="text-xs" data-testid="venster-instructie">📝 Instructie blijft bewaard: {target.deal.outreach_note}</p>}
        {deal && stage && (
          <fieldset className="space-y-2 rounded-lg border border-line p-2" data-testid="vervolgactie">
            <legend className="px-1 text-sm font-medium">Volgende stap bevestigen</legend>
            <label className="block text-sm">Fase na dit contact
              <select name="stage" aria-label="Fase na dit contact" value={stage} onChange={(e) => { const st = e.target.value as OpenStage; setStage(st); setAction(suggestNextAction({ stage: deal.stage as OpenStage, next_action: deal.next_action }, st)); }} className="input mt-1">
                {OPEN_STAGES.map((st) => <option key={st} value={st}>{STAGE_LABELS[st]}</option>)}
              </select>
            </label>
            <label className="block text-sm">Volgende actie
              <input name="next_action" value={action} onChange={(e) => setAction(e.target.value)} required minLength={2} maxLength={200} className="input mt-1" />
            </label>
            <label className="block text-sm">Datum vervolgactie
              <input name="next_action_date" type="date" value={date} min={today} onChange={(e) => setDate(e.target.value)} required className="input mt-1" />
            </label>
            <div className="flex flex-wrap gap-1.5" aria-label="Snel kiezen">
              {QUICK.map((n) => { const d = plusDays(today, n); return (
                <button key={n} type="button" onClick={() => setDate(d)} aria-pressed={date === d} className={`chip min-h-9${date === d ? " chip-on" : ""}`}>
                  {n === 1 ? "Morgen" : `Over ${n} dagen`}
                </button>
              ); })}
            </div>
          </fieldset>
        )}
        {error && <p role="alert" className="text-sm text-danger">{error}</p>}
        <div className="flex gap-2 justify-end">
          <button type="button" className="btn-ghost" onClick={onClose}>Annuleren</button>
          <button className="btn-primary" disabled={pending}>{pending ? "Opslaan…" : error ? "Opnieuw proberen" : "Opslaan"}</button>
        </div>
      </form>
    </div>
  );
}
