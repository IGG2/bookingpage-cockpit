import { expect, test } from "vitest";
import { MemoryRepo } from "@/data/memory-repo";
import { TaskImportInput, TaskInput } from "@/data/schemas";
import { filterTasks, readTaskFilters, sortTasks, taskStats } from "@/lib/tasks";

test("de opdrachtvolgorde en telling houden rekening met de deadline en afgeronde taken", async () => {
  const repo = new MemoryRepo();
  await repo.insert("tasks", { title: "Klaar", workstream: "sales", status: "afgerond", due_date: "2026-12-09" });
  await repo.insert("tasks", { title: "Te laat", workstream: "sales", due_date: "2026-12-10" });
  await repo.insert("tasks", { title: "Te testen", workstream: "demos", status: "geblokkeerd" });
  await repo.insert("tasks", { title: "Later", workstream: "demos", priority: "hoog", due_date: "2026-12-15" });
  const tasks = await repo.list("tasks");
  const today = "2026-12-11";
  expect(taskStats(tasks, today)).toEqual({ total: 4, open: 3, overdue: 1, blocked: 1, completed: 1 });
  expect(sortTasks(tasks, today).map(({ title }) => title)).toEqual(["Te laat", "Te testen", "Later", "Klaar"]);
  const filters = readTaskFilters({ q: "  TE LAAT ", status: "te_laat", workstream: "sales" });
  expect(filterTasks(tasks, filters, new Map(), today).map(({ title }) => title)).toEqual(["Te laat"]);
});

test("herimport behoudt de aangepaste opdracht, ook bij een herhaalde sleutel in het bestand", async () => {
  const repo = new MemoryRepo();
  const task = { title: "Demo controleren", workstream: "demos", import_key: "bookingpage/demo" };
  const { tasks } = TaskImportInput.parse({ version: 1, tasks: [task, task] });
  expect(await repo.importTasks(tasks)).toBe(1);
  const [imported] = await repo.list("tasks");
  await repo.update("tasks", imported.id, { status: "afgerond" });
  expect(await repo.importTasks(tasks)).toBe(0);
  expect(await repo.list("tasks")).toMatchObject([{ id: imported.id, status: "afgerond" }]);
});

test("onmogelijke datums en bronlinks met een ongeschikt protocol worden geweigerd", () => {
  const task = { title: "Demo testen", workstream: "demos" };
  expect(TaskInput.safeParse({ ...task, due_date: "2026-02-31" }).success).toBe(false);
  expect(TaskInput.safeParse({ ...task, source_url: "javascript:alert(1)" }).success).toBe(false);
  expect(TaskInput.safeParse({ ...task, due_date: "2026-12-11", source_url: "https://example.com/demo" }).success).toBe(true);
});

test("expliciet lege projectid wordt geweigerd en nooit opgeslagen", async () => {
  const repo = new MemoryRepo();
  const { tasks } = TaskImportInput.parse({ version: 1, tasks: [{ title: "Demo", workstream: "demos", import_key: "test/empty" }] });
  await expect(repo.importTasks(tasks, "")).rejects.toThrow("Project niet gevonden");
  expect(await repo.list("tasks")).toEqual([]);
  expect(await repo.importTasks(tasks)).toBe(1);
  expect(await repo.list("tasks")).toMatchObject([{ project_id: null }]);
});
