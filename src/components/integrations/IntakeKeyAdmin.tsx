"use client";
import { useState, useTransition } from "react";
import { createIntakeKeyAction, revokeIntakeKeyAction } from "@/data/actions";
import type { IntakeKeyInfo } from "@/data/repo";

const fmt = (iso: string | null) => (iso ? new Date(iso).toLocaleString("nl-NL", { timeZone: "America/Paramaribo", dateStyle: "short", timeStyle: "short" }) : "—");

/** Beheer van de intakesleutel: aanmaken (eenmalig tonen) en intrekken. */
export function IntakeKeyAdmin({ keys }: { keys: IntakeKeyInfo[] }) {
  const [pending, start] = useTransition();
  const [fresh, setFresh] = useState<string | null>(null);
  const active = keys.find((k) => !k.revoked_at);

  return (
    <section className="card space-y-3 text-sm" data-testid="intake-sleutel">
      <div className="flex justify-between items-center gap-2">
        <span className="font-medium">Prospect-intake (geplande Claude-taak)</span>
        <span className={`pill ${active ? "bg-ok! text-white!" : ""}`}>{active ? "Actieve sleutel" : "Geen sleutel"}</span>
      </div>
      <p className="text-muted">
        Eén sleutel voor deze werkruimte, alleen om nieuwe prospects onder <strong>Nieuw</strong> toe te voegen (max. 10 per dag).
        De sleutel kan niets lezen.
      </p>
      <div className="rounded-xl bg-line/40 p-3 space-y-1" data-testid="intake-aanbevolen">
        <p className="font-medium">Aanbevolen: als Network Secret in de aparte Claude-omgeving</p>
        <p className="text-xs text-muted">
          Host <code>bookingpage-cockpit.vercel.app</code>, header <code>Authorization</code>, prefix <code>Bearer</code>.
          De proxy voegt de sleutel zelf toe aan verzoeken naar alleen die host; de instructie van de taak bevat dan geen sleutel en geen variabele.
          Alternatief: omgevingsvariabele <code>COCKPIT_PROSPECT_INTAKE_TOKEN</code>, alleen gebruikt in de Authorization-header.
        </p>
      </div>
      {active && (
        <p data-testid="intake-actief">
          <code>{active.key_prefix}…</code> · aangemaakt {fmt(active.created_at)} · laatst gebruikt {fmt(active.last_used_at)}
        </p>
      )}
      {fresh && (
        <div className="rounded-xl border border-gold bg-gold/10 p-3 space-y-1" role="status">
          <p className="font-medium">Kopieer deze sleutel nu. Hij wordt niet opnieuw getoond.</p>
          <input readOnly value={fresh} aria-label="Nieuwe intakesleutel" className="input font-mono text-xs" onFocus={(e) => e.currentTarget.select()} />
          <p className="text-xs text-muted">Deel hem niet in chat of e-mail; plak hem alleen in de Network Secret (of omgevingsvariabele) van de geplande taak. Een nieuwe sleutel trekt de vorige in, in één stap; mislukt dat, dan blijft de huidige werken.</p>
        </div>
      )}
      <div className="flex flex-wrap gap-2">
        <button type="button" className="btn-primary" disabled={pending}
          onClick={() => start(async () => { setFresh((await createIntakeKeyAction()).token); })}>
          {active ? "Nieuwe sleutel (vorige intrekken)" : "Sleutel aanmaken"}
        </button>
        {active && (
          <button type="button" className="btn-ghost" disabled={pending}
            onClick={() => start(async () => { await revokeIntakeKeyAction(active.id); setFresh(null); })}>
            Sleutel intrekken
          </button>
        )}
      </div>
    </section>
  );
}
