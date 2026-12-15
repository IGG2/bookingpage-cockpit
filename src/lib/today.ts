import { formatInTimeZone } from "date-fns-tz";
import { addDays, differenceInCalendarDays, format, parseISO } from "date-fns";
import type { Deal, Project } from "./types";

/** Directe link naar de Pipeline-kaart van deze deal (opent de kaart bovenaan, ook op mobiel). */
export const dealHref = (id: string) => `/pipeline?kaart=${encodeURIComponent(id)}#${id}`;

export const TZ = "America/Paramaribo";

export type TodayItem = { kind: "followup" | "geen_stap" | "deadline"; title: string; detail: string; overdue: boolean; href: string; sortKey: string };
export type DealWithContact = Deal & { contact_name: string; last_touch_at: string | null };

/** 'YYYY-MM-DD' van `d` in de tijdzone van Suriname. */
export const localDay = (d: Date, tz = TZ) => formatInTimeZone(d, tz, "yyyy-MM-dd");

export function todayItems(deals: DealWithContact[], projects: Project[], now: Date, tz = TZ): TodayItem[] {
  const today = localDay(now, tz);
  const items: TodayItem[] = [];

  for (const d of deals) {
    if (d.stage === "gewonnen" || d.stage === "verloren") continue;
    if (!d.next_action_date) {
      items.push({ kind: "geen_stap", title: `${d.contact_name} opvolgen`, detail: "Geen volgende stap", overdue: true, href: dealHref(d.id), sortKey: "0000" });
      continue;
    }
    if (d.next_action_date > today) continue;
    let detail = d.next_action ?? "Opvolgen";
    if (d.stage === "offerte" && d.last_touch_at) {
      const days = differenceInCalendarDays(parseISO(today), parseISO(localDay(new Date(d.last_touch_at), tz)));
      detail = `Offerte verstuurd, al ${days} dagen geen reactie`;
    }
    items.push({ kind: "followup", title: `${d.contact_name} opvolgen`, detail, overdue: d.next_action_date < today, href: dealHref(d.id), sortKey: d.next_action_date });
  }

  const weekEnd = format(addDays(parseISO(today), 7), "yyyy-MM-dd");
  for (const p of projects) {
    if (p.stage === "live" || p.stage === "onderhoud" || !p.deadline || p.deadline > weekEnd) continue;
    items.push({ kind: "deadline", title: `Deadline ${p.name}`, detail: `Oplevering ${p.deadline}`, overdue: p.deadline < today, href: `/projecten#project-${p.id}`, sortKey: p.deadline });
  }

  return items.sort((a, b) => Number(b.overdue) - Number(a.overdue) || a.sortKey.localeCompare(b.sortKey));
}
