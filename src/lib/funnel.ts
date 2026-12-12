import type { Deal, DealStage, Goal } from "./types";

const ORDER: DealStage[] = ["nieuw", "prospect", "benaderd", "gesprek", "demo", "offerte", "gewonnen"];
const reached = (d: Deal, s: DealStage) => d.stage !== "verloren" && ORDER.indexOf(d.stage) >= ORDER.indexOf(s);

/** Cumulatieve funnel: een deal in 'offerte' telt ook bij 'gesprek'. */
export function funnel(deals: Deal[], touchpointCount: number) {
  const count = (s: DealStage) => deals.filter((d) => reached(d, s)).length;
  return { interacties: touchpointCount, gesprek: count("gesprek"), offerte: count("offerte"), gewonnen: count("gewonnen") };
}

/** Voortgang van een doel; op schema als % ≥ verstreken % van de looptijd. */
export function goalProgress(g: Goal, now: Date = new Date()): { pct: number; onSchedule: boolean } {
  const pct = Math.min(100, Math.round((g.current / g.target) * 100));
  const start = new Date(g.created_at).getTime(), end = new Date(g.deadline).getTime();
  const elapsed = end > start ? Math.min(100, Math.max(0, ((now.getTime() - start) / (end - start)) * 100)) : 100;
  return { pct, onSchedule: pct >= Math.floor(elapsed) };
}
