import { localDay, TZ } from "./today";
import type { Deal } from "./types";

type D = Pick<Deal, "id" | "stage" | "created_at" | "won_at">;

/** Deals die vandaag (kalender van Paramaribo) zijn toegevoegd of gewonnen. */
export function pipelineToday<T extends D>(deals: T[], now: Date, tz = TZ) {
  const today = localDay(now, tz);
  const onToday = (iso: string | null) => iso !== null && localDay(new Date(iso), tz) === today;
  return {
    today,
    added: deals.filter((d) => onToday(d.created_at)),
    won: deals.filter((d) => d.stage === "gewonnen" && onToday(d.won_at)),
  };
}
