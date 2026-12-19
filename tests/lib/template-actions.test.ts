import { expect, test, vi } from "vitest";
import { MemoryRepo } from "@/data/memory-repo";
import { SupabaseRepo } from "@/data/supabase-repo";
import { TaskImportInput } from "@/data/schemas";
import { getRepo } from "@/data/index";
import { revalidatePath } from "next/cache";
import { applyTemplateAction } from "@/data/template-actions";
import type { SupabaseClient } from "@supabase/supabase-js";

vi.mock("@/data/index", () => ({ getRepo: vi.fn() }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));

test("cachefout na opslag meldt succesvolle insert en veilige herhaling", async () => {
  const repo = new MemoryRepo();
  const project = await repo.insert("projects", { name: "Fictief", type: "booking" });
  vi.mocked(getRepo).mockResolvedValue(repo);
  vi.mocked(revalidatePath).mockImplementation(() => { throw new Error("synthetische refreshfout"); });
  const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
  try {
    const input = { projectId: project.id, confirmed: true as const, config: { template: "booking" as const, businessName: "Fictief", slug: "fictief", currency: "SRD" as const, addOns: [] } };
    const result = await applyTemplateAction(input);
    expect(result.ok).toBe(true);
    if (!result.ok) throw new Error("expected saved result");
    expect(result.refreshWarning).toBe(true);
    expect(result.inserted).toBeGreaterThan(0);
    expect(await repo.list("tasks")).toHaveLength(result.inserted);
    expect(await applyTemplateAction(input)).toMatchObject({ ok: true, inserted: 0, skipped: result.inserted, refreshWarning: true });
    expect(warn).toHaveBeenCalledWith("Template tasks saved; cache refresh failed");
  } finally {
    warn.mockRestore();
  }
});

test("Supabase repo weigert lege projectid vóór databaseverzoek", async () => {
  const from = vi.fn();
  const repo = new SupabaseRepo({ from } as unknown as SupabaseClient, "synthetische-workspace");
  const { tasks } = TaskImportInput.parse({ version: 1, tasks: [{ title: "Demo", workstream: "demos", import_key: "test/empty" }] });
  await expect(repo.importTasks(tasks, "")).rejects.toThrow("Project niet gevonden");
  expect(from).not.toHaveBeenCalled();
});
