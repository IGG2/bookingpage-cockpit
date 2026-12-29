import { z } from "zod";
import { inDailySalesWork } from "./sales";
import { sortTasks, tasksHref } from "./tasks";
import { dealHref, localDay, todayItems } from "./today";
import type { DashboardData } from "@/data/service";
import type { Task } from "./types";

export const DAY_BUDGETS = [30, 60, 120] as const;
export type DayBudget = (typeof DAY_BUDGETS)[number];
export const MAX_FOCUS_ITEMS = 4;

type ActionKind = "uitvoering" | "opvolging" | "reactie" | "projectdeadline";
type Timing = "te_laat" | "vandaag" | "later";

export type AssistantItem = {
  id: string;
  kind: ActionKind;
  timing: Timing;
  title: string;
  detail: string;
  href: string;
  minutes: number;
  priority: Task["priority"];
  task?: Pick<Task, "id" | "title" | "status">;
};

const timingRank: Record<Timing, number> = { te_laat: 0, vandaag: 1, later: 2 };
const timingOf = (date: string | null, today: string): Timing => date && date < today ? "te_laat" : date === today ? "vandaag" : "later";

export function assistantPlan(
  data: Pick<DashboardData, "deals" | "projects">,
  tasks: Task[],
  now: Date,
  budget: DayBudget,
) {
  const day = localDay(now);
  const projects = new Map(data.projects.map(project => [project.id, project.name]));
  const unfinished = sortTasks(tasks.filter(task => task.status !== "afgerond"), day);
  const waiting = unfinished.filter(task => task.status === "geblokkeerd" || task.status === "wacht_op_feedback");
  const items: AssistantItem[] = unfinished.filter(task => task.status === "te_doen" || task.status === "bezig").map(task => ({
    id: task.id,
    kind: "uitvoering",
    timing: timingOf(task.due_date, day),
    title: task.title,
    detail: task.next_step || projects.get(task.project_id ?? "") || "Open de opdracht om de volgende stap te bepalen.",
    href: tasksHref(task.project_id ? { project: task.project_id } : {}, task.id),
    minutes: 30,
    priority: task.priority,
    task: { id: task.id, title: task.title, status: task.status },
  }));

  for (const deal of data.deals) {
    if (deal.stage === "gewonnen" || deal.stage === "verloren") continue;
    if (deal.replyPending) {
      items.push({
        id: deal.id, kind: "reactie", timing: "vandaag", title: `Reactie van ${deal.contact_name}`,
        detail: "Beoordeel de ontvangen reactie in de inbox.", href: "/verkoop/reacties",
        minutes: 10, priority: "hoog",
      });
    } else if (inDailySalesWork(deal) && !deal.optOut && !deal.wait?.giveUp && deal.temperature !== "stop" &&
      deal.next_action_date && deal.next_action_date <= day && deal.next_action?.trim()) {
      items.push({
        id: deal.id, kind: "opvolging", timing: timingOf(deal.next_action_date, day),
        title: `${deal.contact_name} opvolgen`, detail: deal.next_action,
        href: dealHref(deal.id), minutes: 15, priority: deal.contact_priority === "A" ? "hoog" : "normaal",
      });
    }
  }

  for (const project of todayItems([], data.projects, now)) {
    items.push({
      id: project.href, kind: "projectdeadline", timing: timingOf(project.sortKey, day),
      title: project.title, detail: project.detail, href: project.href, minutes: 15, priority: "hoog",
    });
  }
  items.sort((a, b) => timingRank[a.timing] - timingRank[b.timing] ||
    Number(b.kind === "reactie") - Number(a.kind === "reactie") ||
    Number(b.priority === "hoog") - Number(a.priority === "hoog"));

  let minutes = 0;
  const focus: AssistantItem[] = [];
  for (const item of items) {
    if (focus.length === MAX_FOCUS_ITEMS) break;
    if (minutes + item.minutes > budget) continue;
    minutes += item.minutes;
    focus.push(item);
  }
  return {
    day, budget, focus,
    waiting: waiting.map(task => ({
      id: task.id, title: task.title, status: task.status,
      href: tasksHref(task.project_id ? { project: task.project_id } : {}, task.id),
    })),
    pending: items.length - focus.length,
    plannedMinutes: minutes,
  };
}

export function assistantModelInput(items: AssistantItem[], budget: DayBudget) {
  return {
    minuten: budget,
    acties: items.map((item, index) => ({
      nummer: index + 1, type: item.kind, planning: item.timing, prioriteit: item.priority, minuten: item.minutes,
    })),
  };
}

export function readAssistantAdvice(text: string, maxNumber: number) {
  const schema = z.array(z.object({
    nummer: z.number().int().min(1).max(maxNumber),
    aanpak: z.string().trim().min(5).max(250),
  })).length(maxNumber).refine(items => new Set(items.map(item => item.nummer)).size === items.length);
  try {
    const result = schema.safeParse(JSON.parse(text));
    return result.success ? result.data : null;
  } catch {
    return null;
  }
}
