import { differenceInCalendarDays, parseISO } from "date-fns";
import { taskIsOverdue, taskStats, tasksHref } from "./tasks";
import { localDay, todayItems, TZ, type DealWithContact, type TodayItem } from "./today";
import { TASK_PRIORITIES, type Project, type Task } from "./types";

export type BriefingAction = {
  id: string;
  kind: "opdracht" | "klant";
  title: string;
  detail: string;
  tone: "te_laat" | "geblokkeerd" | "vandaag";
  href: string;
};

export type DailyBriefing = {
  today: string;
  summary: string;
  counts: { overdueTasks: number; blockedTasks: number; followUps: number };
  actions: BriefingAction[];
  more: number;
  links: { overdue: string; blocked: string; followUps: string };
};

export const BRIEFING_LIMIT = 5;

type Ranked = { action: BriefingAction; rank: number; date: string; prio: number };

const days = (n: number) => `${n} ${n === 1 ? "dag" : "dagen"} te laat`;
const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

function sentence(c: DailyBriefing["counts"]): string {
  const parts = [
    c.overdueTasks && `${plural(c.overdueTasks, "opdracht", "opdrachten")} te laat`,
    c.blockedTasks && `${c.blockedTasks} geblokkeerd`,
    c.followUps && `${plural(c.followUps, "klant", "klanten")} om op te volgen`,
  ].filter(Boolean) as string[];
  if (!parts.length) return "Geen achterstand. Tijd voor nieuwe outreach.";
  const last = parts.pop()!;
  return `${parts.length ? `${parts.join(", ")} en ${last}` : last}.`.replace(/^./, (s) => s.toUpperCase());
}

/**
 * Read-only dagbriefing: de eerstvolgende acties uit achterstallige of geblokkeerde
 * opdrachten en openstaande klantopvolging, op de kalender van Paramaribo.
 * Volgorde: te laat (oudste eerst, hoge prioriteit voor) → geblokkeerd → opvolging vandaag.
 */
export function dailyBriefing(
  input: { deals: DealWithContact[]; projects: Project[]; tasks: Task[] },
  now: Date,
  tz = TZ,
): DailyBriefing {
  const today = localDay(now, tz);
  const projectName = new Map(input.projects.map((p) => [p.id, p.name]));
  const ranked: Ranked[] = [];

  for (const t of input.tasks) {
    if (t.status === "afgerond") continue;
    const overdue = taskIsOverdue(t, today);
    if (!overdue && t.status !== "geblokkeerd") continue;
    const project = t.project_id ? projectName.get(t.project_id) : undefined;
    const lead = overdue ? days(differenceInCalendarDays(parseISO(today), parseISO(t.due_date!))) : "Geblokkeerd";
    ranked.push({
      action: {
        id: t.id, kind: "opdracht", title: t.title,
        detail: [lead, overdue ? project : (t.next_step ?? project)].filter(Boolean).join(" · "),
        tone: overdue ? "te_laat" : "geblokkeerd", href: tasksHref({}, t.id),
      },
      rank: overdue ? 0 : 1, date: t.due_date ?? "9999-12-31", prio: TASK_PRIORITIES.indexOf(t.priority),
    });
  }

  let followUps = 0;
  for (const item of todayItems(input.deals, [], now, tz)) {
    if (item.kind === "deadline") continue;
    followUps++;
    const id = item.href.split("#")[1]; // dealHref eindigt op #<deal-id>
    const dated = item.kind === "followup";
    const lead = item.overdue && dated ? days(differenceInCalendarDays(parseISO(today), parseISO(item.sortKey))) : null;
    ranked.push({
      action: {
        id, kind: "klant", title: item.title, detail: [lead, item.detail].filter(Boolean).join(" · "),
        tone: item.overdue ? "te_laat" : "vandaag", href: item.href,
      },
      rank: item.overdue ? 0 : 2, date: dated ? item.sortKey : "9999-12-31", prio: 1,
    });
  }

  ranked.sort((a, b) => a.rank - b.rank || a.date.localeCompare(b.date) || a.prio - b.prio);
  const stats = taskStats(input.tasks, today);
  const counts = { overdueTasks: stats.overdue, blockedTasks: stats.blocked, followUps };

  return {
    today,
    summary: sentence(counts),
    counts,
    actions: ranked.slice(0, BRIEFING_LIMIT).map((r) => r.action),
    more: Math.max(0, ranked.length - BRIEFING_LIMIT),
    links: { overdue: tasksHref({ status: "te_laat" }), blocked: tasksHref({ status: "geblokkeerd" }), followUps: "/pipeline" },
  };
}

/**
 * Items voor de kaart "Vandaag doen" zonder de klantopvolging die al als eigen actie in de briefing staat.
 * Vergelijkt op de directe deal-link (`/pipeline#<deal-id>`), dus uniek per deal. Klanten buiten de eerste
 * vijf briefing-acties en alle projectdeadlines blijven staan, in de oorspronkelijke volgorde.
 */
export function withoutBriefed(items: TodayItem[], briefing: DailyBriefing): TodayItem[] {
  const shown = new Set(briefing.actions.filter((a) => a.kind === "klant").map((a) => a.href));
  return items.filter((i) => i.kind === "deadline" || !shown.has(i.href));
}
