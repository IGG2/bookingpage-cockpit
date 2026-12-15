import { dealHref, localDay, TZ } from "./today";
import { inDailySalesWork } from "./sales";
import type { Contact, Deal } from "./types";

export const WORK_FILTERS = ["alle", "te_laat", "vandaag", "geen_stap"] as const;
export type WorkFilter = (typeof WORK_FILTERS)[number];
export type WorkBucket = Exclude<WorkFilter, "alle">;
export const WORK_LABELS: Record<WorkFilter, string> = { alle: "Alles", te_laat: "Te laat", vandaag: "Vandaag", geen_stap: "Zonder volgende stap" };

type WorkDeal = Pick<Deal, "id" | "stage" | "next_action" | "next_action_date" | "service"> & {
  contact_name: string; contact_priority: "A" | "B" | "C" | "D" | "X" | null; contact_location?: string | null; contact_booking_system?: Contact["booking_system"];
};
export type WorkItem = {
  id: string; name: string; bucket: WorkBucket; priority: WorkDeal["contact_priority"]; stage: Deal["stage"];
  action: string | null; date: string | null; href: string;
};

/** Bucket op de kalender van Paramaribo; null = later gepland (niet in de werkvoorraad). */
export function workBucket(d: Pick<Deal, "stage" | "next_action" | "next_action_date">, today: string): WorkBucket | null {
  if (d.stage === "gewonnen" || d.stage === "verloren") return null;
  if (!d.next_action_date || !d.next_action?.trim()) return "geen_stap";
  if (d.next_action_date < today) return "te_laat";
  if (d.next_action_date === today) return "vandaag";
  return null;
}

/**
 * Volledige werkvoorraad: alle open deals die te laat zijn, vandaag aan de beurt zijn of geen volgende stap hebben.
 * Prioriteit A bovenaan; binnen elke groep op opvolgdatum (oudste eerst, zonder datum vóór alles), dan op naam.
 */
export function workQueue(deals: WorkDeal[], now: Date, tz = TZ) {
  const today = localDay(now, tz);
  const items: WorkItem[] = [];
  for (const d of deals) {
    if (!inDailySalesWork(d)) continue;
    const bucket = workBucket(d, today);
    if (!bucket) continue;
    items.push({ id: d.id, name: d.contact_name, bucket, priority: d.contact_priority, stage: d.stage, action: d.next_action?.trim() || null, date: d.next_action_date, href: dealHref(d.id) });
  }
  items.sort((a, b) => Number(b.priority === "A") - Number(a.priority === "A")
    || (a.date ?? "0000-00-00").localeCompare(b.date ?? "0000-00-00") || a.name.localeCompare(b.name, "nl"));
  const counts: Record<WorkFilter, number> = { alle: items.length, te_laat: 0, vandaag: 0, geen_stap: 0 };
  for (const i of items) counts[i.bucket]++;
  return { today, items, counts, filter: (f: WorkFilter) => (f === "alle" ? items : items.filter((i) => i.bucket === f)) };
}

export const parseWorkFilter = (v: string | undefined): WorkFilter => ((WORK_FILTERS as readonly string[]).includes(v ?? "") ? (v as WorkFilter) : "alle");
