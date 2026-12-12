import { expect, test } from "vitest";
import { dailyBriefing, withoutBriefed } from "@/lib/briefing";
import { todayItems } from "@/lib/today";
import type { Task } from "@/lib/types";
import { deal, project } from "../fixtures";

// 11 dec 12:00 in Paramaribo (UTC−3)
const now = new Date("2026-12-11T15:00:00Z");
const d = (p: Parameters<typeof deal>[0] = {}) => ({ ...deal(p), contact_name: p?.id ?? "Klant", last_touch_at: null as string | null });
let n = 0;
const task = (p: Partial<Task> = {}): Task => ({
  id: `t${++n}`, project_id: null, title: "Taak", workstream: "klantwerk", status: "te_doen", priority: "normaal",
  due_date: null, next_step: null, source_url: null, import_key: null,
  created_at: "2026-12-01T12:00:00Z", updated_at: "2026-12-01T12:00:00Z", ...p,
});

test("lege werkruimte: geen acties, nette samenvatting", () => {
  const b = dailyBriefing({ deals: [], projects: [], tasks: [] }, now);
  expect(b.actions).toEqual([]);
  expect(b.counts).toEqual({ overdueTasks: 0, blockedTasks: 0, followUps: 0 });
  expect(b.summary).toBe("Geen achterstand. Tijd voor nieuwe outreach.");
});

test("volgorde: te laat (oudste eerst) → geblokkeerd → opvolging vandaag", () => {
  const b = dailyBriefing({
    deals: [d({ id: "vandaag", next_action_date: "2026-12-11" }), d({ id: "eergisteren", next_action_date: "2026-12-09" })],
    projects: [],
    tasks: [
      task({ id: "blok", status: "geblokkeerd" }),
      task({ id: "gisteren", due_date: "2026-12-10" }),
    ],
  }, now);
  expect(b.actions.map((a) => a.id)).toEqual(["eergisteren", "gisteren", "blok", "vandaag"]);
});

test("bij gelijke datum gaat hoge prioriteit voor, opvolging zonder stap na gedateerde achterstand", () => {
  const b = dailyBriefing({
    deals: [d({ id: "zonder-stap", next_action_date: null })],
    projects: [],
    tasks: [task({ id: "normaal", due_date: "2026-12-10" }), task({ id: "hoog", due_date: "2026-12-10", priority: "hoog" })],
  }, now);
  expect(b.actions.map((a) => a.id)).toEqual(["hoog", "normaal", "zonder-stap"]);
});

test("afgeronde, toekomstige en niet-geblokkeerde opdrachten van vandaag tellen niet", () => {
  const b = dailyBriefing({ deals: [], projects: [], tasks: [
    task({ status: "afgerond", due_date: "2026-12-01" }),
    task({ due_date: "2026-12-12" }),
    task({ due_date: "2026-12-11" }),
  ] }, now);
  expect(b.actions).toEqual([]);
});

test("gewonnen en verloren deals en projectdeadlines komen niet in de briefing", () => {
  const b = dailyBriefing({
    deals: [d({ stage: "gewonnen", next_action_date: "2026-12-01" }), d({ stage: "verloren" })],
    projects: [project({ deadline: "2026-12-12" })], tasks: [],
  }, now);
  expect(b.actions).toEqual([]);
});

test("Paramaribo-kalender: 22:00 lokaal op de vervaldag is nog niet te laat", () => {
  const late = new Date("2026-12-12T01:00:00Z"); // 11 dec 22:00 SRT, al 12 dec in UTC
  const b = dailyBriefing({ deals: [], projects: [], tasks: [task({ due_date: "2026-12-11" })] }, late);
  expect(b.actions).toEqual([]);
  expect(b.today).toBe("2026-12-11");
});

test("links wijzen naar opdracht- en pipelineschermen", () => {
  const b = dailyBriefing({
    deals: [d({ id: "deal1", next_action_date: "2026-12-10" })], projects: [],
    tasks: [task({ id: "taak1", due_date: "2026-12-09" })],
  }, now);
  expect(b.actions.map((a) => a.href)).toEqual(["/opdrachten#taak-taak1", "/pipeline?kaart=deal1#deal1"]);
  expect(b.links).toEqual({ overdue: "/opdrachten?status=te_laat", blocked: "/opdrachten?status=geblokkeerd", followUps: "/pipeline" });
});

test("detail: dagen te laat, geblokkeerd met volgende stap, projectnaam", () => {
  const p = project({ id: "p1", name: "Barber Kev" });
  const b = dailyBriefing({ deals: [], projects: [p], tasks: [
    task({ id: "a", title: "Flow testen", due_date: "2026-12-08", project_id: "p1" }),
    task({ id: "b", title: "Herinneringen", status: "geblokkeerd", next_step: "Wacht op verificatie" }),
  ] }, now);
  expect(b.actions[0]).toMatchObject({ kind: "opdracht", title: "Flow testen", detail: "3 dagen te laat · Barber Kev", tone: "te_laat" });
  expect(b.actions[1]).toMatchObject({ kind: "opdracht", title: "Herinneringen", detail: "Geblokkeerd · Wacht op verificatie", tone: "geblokkeerd" });
});

test("maximaal 5 acties, tellingen over alles, samenvatting in gewone taal", () => {
  const tasks = Array.from({ length: 6 }, (_, i) => task({ due_date: `2026-12-0${i + 1}` }));
  const b = dailyBriefing({ deals: [d({ next_action_date: "2026-12-11" })], projects: [], tasks: [...tasks, task({ status: "geblokkeerd" })] }, now);
  expect(b.actions).toHaveLength(5);
  expect(b.counts).toEqual({ overdueTasks: 6, blockedTasks: 1, followUps: 1 });
  expect(b.more).toBe(3);
  expect(b.summary).toBe("6 opdrachten te laat, 1 geblokkeerd en 1 klant om op te volgen.");
});

test("Vandaag doen: klanten die al als actie in de briefing staan vallen weg, de rest blijft in volgorde", () => {
  const deals = [
    d({ id: "a", next_action_date: "2026-12-04" }), d({ id: "b", next_action_date: "2026-12-05" }),
    d({ id: "c", next_action_date: "2026-12-06" }), d({ id: "e", next_action_date: "2026-12-07" }),
    d({ id: "f", next_action_date: "2026-12-08" }), d({ id: "g", next_action_date: "2026-12-11" }),
  ];
  const projects = [
    project({ id: "p2", name: "Later", stage: "bouw", deadline: "2026-12-15" }),
    project({ id: "p1", name: "Vroeg", stage: "bouw", deadline: "2026-12-10" }),
  ];
  const items = todayItems(deals, projects, now);
  const b = dailyBriefing({ deals, projects, tasks: [] }, now);
  expect(b.actions.map((a) => a.id)).toEqual(["a", "b", "c", "e", "f"]);
  const rest = withoutBriefed(items, b);
  // deal g valt buiten de eerste vijf en blijft zichtbaar; beide deadlines blijven, in de oorspronkelijke volgorde
  expect(rest.map((i) => i.href)).toEqual(items.filter((i) => !["a", "b", "c", "e", "f"].some((id) => i.href === `/pipeline?kaart=${id}#${id}`)).map((i) => i.href));
  expect(rest.map((i) => i.title)).toEqual(["Deadline Vroeg", "g opvolgen", "Deadline Later"]);
});

test("Vandaag doen: vergelijking op directe deal-link, niet op titel", () => {
  const deals = [d({ id: "x", next_action_date: "2026-12-10" }), { ...d({ id: "y", next_action_date: "2026-12-11" }), contact_name: "x" }];
  const b = dailyBriefing({ deals: [deals[0]], projects: [], tasks: [] }, now);
  const rest = withoutBriefed(todayItems(deals, [], now), b);
  // zelfde titel "x opvolgen", andere deal → blijft staan
  expect(rest.map((i) => i.href)).toEqual(["/pipeline?kaart=y#y"]);
});

test("Vandaag doen: alles al in de briefing → lege lijst", () => {
  const deals = [d({ id: "a", next_action_date: "2026-12-11" })];
  const b = dailyBriefing({ deals, projects: [], tasks: [] }, now);
  expect(withoutBriefed(todayItems(deals, [], now), b)).toEqual([]);
});
