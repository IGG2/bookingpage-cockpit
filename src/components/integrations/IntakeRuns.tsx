import Link from "next/link";
import { intakeHealth, INTAKE_SCHEDULE, runSignals, runTime } from "@/lib/intake-status";
import { rotationFor } from "@/lib/prospect-rotation";
import { localDay } from "@/lib/today";
import { SOURCE_PROBLEM_LABELS, type IntakeRun } from "@/lib/types";

const STATUS = {
  ok: { text: "Vandaag gedraaid", cls: "bg-ok! text-white!" },
  gepland: { text: `Gepland om ${INTAKE_SCHEDULE.replace(":", ".")} uur`, cls: "" },
  uitgebleven: { text: "Intakeverslag ontbreekt", cls: "bg-danger! text-white!" },
  geen_sleutel: { text: "Geen actieve intakesleutel", cls: "bg-danger! text-white!" },
} as const;

/**
 * Resultaat van de dagelijkse Claude-taak: laatste uitvoering met tellingen (ook bij nul nieuw), de focus van vandaag
 * uit het wisselschema, bronproblemen en een signaal als de run uitblijft. Alleen tellingen; geen contactgegevens.
 */
export function IntakeRuns({ runs, hasActiveKey, now = new Date(), history = false }: {
  runs: IntakeRun[]; hasActiveKey: boolean; now?: Date; history?: boolean;
}) {
  const health = intakeHealth(runs, hasActiveKey, now);
  const run = health.kind === "ok" ? health.run : health.last;
  const today = localDay(now);
  const focus = rotationFor(today);
  const s = STATUS[health.kind];
  return (
    <section className="card space-y-2" data-testid="intake-runs" data-status={health.kind} aria-labelledby="intake-runs-titel">
      <h2 id="intake-runs-titel" className="card-title">Prospect-intake <span className={`pill ${s.cls}`} data-testid="intake-status">{s.text}</span></h2>
      {run ? (
        <div className="text-sm space-y-1" data-testid="intake-laatste">
          <p className="text-muted">{health.kind === "ok" ? "Intakeverslag" : "Laatste registratie"} <span data-testid="intake-tijd">{runTime(run)}</span></p>
          <p className="flex flex-wrap gap-1.5 text-xs">
            <span className="pill" data-testid="intake-ontvangen">Ontvangen {run.ontvangen}</span>
            <Link href="/pipeline?vandaag=nieuw" className="pill" data-testid="intake-nieuw">Nieuw {run.nieuw}</Link>
            <span className="pill" data-testid="intake-dubbel">Dubbel {run.dubbel}</span>
            {run.limiet > 0 && <span className="pill text-orange-700" data-testid="intake-limiet">Boven limiet {run.limiet}</span>}
            {run.overgeslagen !== null && <span className="pill text-muted">Overgeslagen {run.overgeslagen}</span>}
          </p>
          {run.nieuw === 0 && <p className="text-xs text-muted" data-testid="intake-nul">Geen nieuwe prospects in deze run{run.dubbel ? `; ${run.dubbel} al bekend` : ""}.</p>}
          {run.bronproblemen.length > 0 && (
            <ul className="text-xs text-danger" data-testid="intake-bronproblemen">
              {run.bronproblemen.map((b, i) => <li key={i}>Bron {b.bron}: {SOURCE_PROBLEM_LABELS[b.reden]}</li>)}
            </ul>
          )}
          {(run.focus_branche || run.focus_wijk || run.focus_bron) && (
            <p className="text-xs text-muted" data-testid="intake-gebruikte-focus">Gebruikte focus: {[run.focus_branche, run.focus_wijk, run.focus_bron].filter(Boolean).join(" · ")}</p>
          )}
          {!run.met_verslag && <p className="text-xs text-orange-700">Deze run leverde geen verslag; werk de taakinstructie bij (zie handleiding).</p>}
        </div>
      ) : <p className="text-sm text-muted" data-testid="intake-geen-runs">Nog geen run ontvangen. De taak draait dagelijks om {INTAKE_SCHEDULE.replace(":", ".")} uur.</p>}
      {health.kind === "uitgebleven" && <p className="text-xs text-danger" data-testid="intake-uitgebleven">Om 09.00 uur ontbrak een intakeverslag van vandaag vanaf 08.00 uur. Controleer de geplande taak en de sleutel in Koppelingen.</p>}
      <p className="text-xs text-muted" data-testid="intake-focus">Focus vandaag ({focus.dag}): {focus.branche} · {focus.wijken.join(", ")} · {focus.bron}</p>
      {history && runs.length > 0 && (
        <table className="w-full text-xs" data-testid="intake-historie">
          <thead className="text-muted text-left"><tr><th className="font-normal py-1">Run</th><th className="font-normal">Ontv.</th><th className="font-normal">Nieuw</th><th className="font-normal">Dubbel</th><th className="font-normal">Signalen</th></tr></thead>
          <tbody className="divide-y divide-line">
            {runs.slice(0, 7).map((r) => (
              <tr key={r.id}><td className="py-1">{runTime(r)}</td><td>{r.ontvangen}</td><td>{r.nieuw}</td><td>{r.dubbel}</td><td className="text-muted">{runSignals(r).join(" · ") || "–"}</td></tr>
            ))}
          </tbody>
        </table>
      )}
    </section>
  );
}
