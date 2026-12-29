import { expect, it } from "vitest";
import { assistantModelInput, assistantPlan, readAssistantAdvice } from "@/lib/day-assistant";
import type { Task } from "@/lib/types";
import { MemoryRepo } from "@/data/memory-repo";
import { getDashboardData } from "@/data/service";

const now = new Date("2026-12-12T01:00:00Z");
const task = (id: string, patch: Partial<Task> = {}): Task => ({
  id, project_id: null, title: `Privétaak ${id}`, status: "te_doen", workstream: "klantwerk", priority: "normaal",
  due_date: null, next_step: "Interne vervolgstap", source_url: null, import_key: null,
  created_at: "2026-12-01T12:00:00Z", updated_at: "2026-12-01T12:00:00Z", ...patch,
});

it("past een dagplan binnen de beschikbare tijd en houdt geblokkeerde of afgeronde taken eruit", () => {
  const plan = assistantPlan({ deals: [], projects: [] }, [
    task("later"), task("achterstand", { due_date: "2026-12-10" }),
    task("vandaag", { due_date: "2026-12-11" }), task("blok", { status: "geblokkeerd", due_date: "2026-12-09" }),
    task("wacht", { status: "wacht_op_feedback" }), task("afgerond", { status: "afgerond" }),
  ], now, 60);
  expect(plan.day).toBe("2026-12-11");
  expect(plan.focus.map(item => item.id)).toEqual(["achterstand", "vandaag"]);
  expect(plan.plannedMinutes).toBe(60);
  expect(plan.pending).toBe(1);
  expect(plan.waiting.map(item => item.id)).toEqual(["blok", "wacht"]);
});

it("plant een afgemelde klant niet in voor opvolging", async () => {
  const repo = new MemoryRepo();
  const contact = await repo.insert("contacts", { name: "Voorbeeldsalon" });
  const deal = await repo.insert("deals", {
    contact_id: contact.id, stage: "gesprek", next_action: "Bel terug", next_action_date: "2026-12-11",
  });
  const data = await getDashboardData(repo, now);
  expect(assistantPlan(data, [], now, 30).focus.map(item => item.id)).toEqual([deal.id]);
  data.deals[0].optOut = true;
  expect(assistantPlan(data, [], now, 30).focus).toEqual([]);
});

it("deelt alleen categorieën en tijdsinschattingen en weigert onjuiste modelreferenties", () => {
  const plan = assistantPlan({ deals: [], projects: [] }, [task("interne-id")], now, 30);
  expect(assistantModelInput(plan.focus, 30)).toEqual({
    minuten: 30,
    acties: [{ nummer: 1, type: "uitvoering", planning: "later", prioriteit: "normaal", minuten: 30 }],
  });
  expect(readAssistantAdvice('[{"nummer":2,"aanpak":"Open de opdracht."}]', 1)).toBeNull();
  expect(readAssistantAdvice('[{"nummer":1,"aanpak":"Open de opdracht."},{"nummer":1,"aanpak":"Leg voortgang vast."}]', 2)).toBeNull();
  expect(readAssistantAdvice('[{"nummer":1,"aanpak":"Open de opdracht."}]', 1)).toEqual([{ nummer: 1, aanpak: "Open de opdracht." }]);
});
