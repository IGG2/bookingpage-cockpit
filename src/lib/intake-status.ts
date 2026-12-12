import { formatInTimeZone } from "date-fns-tz";
import { localDay, TZ } from "./today";
import type { IntakeRun } from "./types";

/** Geplande tijd van de dagelijkse Claude-taak (Paramaribo) en de marge voordat we een uitblijvende run melden. */
export const INTAKE_SCHEDULE = "08:00";
export const INTAKE_GRACE = "09:00";

export type IntakeHealth =
  | { kind: "ok"; run: IntakeRun }
  | { kind: "gepland"; last: IntakeRun | null }
  | { kind: "uitgebleven"; last: IntakeRun | null }
  | { kind: "geen_sleutel"; last: IntakeRun | null };

/**
 * Status van de dagelijkse intake op de kalender van Paramaribo. Een run met nul nieuwe prospects telt als gedraaid.
 * Voor de geplande taak verwachten we een intakeverslag vanaf 08.00 uur. Andere runs blijven in het logboek.
 */
export function intakeHealth(runs: IntakeRun[], hasActiveKey: boolean, now: Date, tz = TZ): IntakeHealth {
  const today = localDay(now, tz);
  const sorted = [...runs].sort((a, b) => b.at.localeCompare(a.at));
  const last = sorted[0] ?? null;
  if (!hasActiveKey) return { kind: "geen_sleutel", last };
  const todayRun = sorted.find((run) => run.dag === today && run.met_verslag
    && formatInTimeZone(new Date(run.at), tz, "HH:mm") >= INTAKE_SCHEDULE);
  if (todayRun) return { kind: "ok", run: todayRun };
  return formatInTimeZone(now, tz, "HH:mm") >= INTAKE_GRACE ? { kind: "uitgebleven", last } : { kind: "gepland", last };
}

/** Signalen per run: bronproblemen, daglimiet bereikt, of een run zonder verslag. */
export function runSignals(run: IntakeRun): string[] {
  const out: string[] = [];
  if (run.bronproblemen.length) out.push(`${run.bronproblemen.length} bronprobleem${run.bronproblemen.length === 1 ? "" : "en"}`);
  if (run.limiet > 0) out.push(`${run.limiet} boven de daglimiet`);
  if (!run.met_verslag) out.push("zonder verslag");
  return out;
}

export const runTime = (run: IntakeRun, tz = TZ) => formatInTimeZone(new Date(run.at), tz, "dd-MM HH:mm");
