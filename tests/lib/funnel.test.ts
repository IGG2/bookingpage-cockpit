import { expect, test } from "vitest";
import { funnel, goalProgress } from "@/lib/funnel";
import { deal } from "../fixtures";
import type { Goal } from "@/lib/types";

test("funnel cumulatief", () => {
  const r = funnel([deal({ stage: "gesprek" }), deal({ stage: "gesprek" }), deal({ stage: "offerte" }), deal({ stage: "gewonnen" }), deal({ stage: "verloren" })], 40);
  expect(r).toEqual({ interacties: 40, gesprek: 4, offerte: 2, gewonnen: 1 });
});
const goal = (p: Partial<Goal>): Goal => ({ id: "g", title: "Klanten", target: 10, current: 5, deadline: "2027-01-01", created_at: "2026-11-01T00:00:00Z", ...p });
test("goalProgress 50% op helft looptijd → onSchedule", () => {
  const r = goalProgress(goal({}), new Date("2026-12-01T00:00:00Z"));
  expect(r.pct).toBe(50);
  expect(r.onSchedule).toBe(true);
});
test("goalProgress achter schema", () => expect(goalProgress(goal({ current: 2 }), new Date("2026-12-15T00:00:00Z")).onSchedule).toBe(false));
test("goalProgress max 100%", () => expect(goalProgress(goal({ current: 30 }), new Date("2026-12-01T00:00:00Z")).pct).toBe(100));
