import "server-only";
import { isDemo } from "@/lib/env";
import { createServerSupabase, getWorkspaceId } from "@/lib/supabase/server";
import { seedDemo, seedWerkdag } from "./demo-seed";
import { MemoryRepo, emptyStore } from "./memory-repo";
import type { Repo } from "./repo";
import { SupabaseRepo } from "./supabase-repo";

const g = globalThis as unknown as { __demoRepo?: MemoryRepo; __demoSeeded?: Promise<void> };

/** In demo-modus één gedeelde in-memory store (overleeft hot reload). */
export async function resetDemo(mode: "empty" | "demo" | "werkdag") {
  g.__demoRepo = new MemoryRepo(emptyStore());
  g.__demoSeeded = mode === "demo" ? seedDemo(g.__demoRepo) : mode === "werkdag" ? seedWerkdag(g.__demoRepo) : Promise.resolve();
  await g.__demoSeeded;
}

export async function getDemoRepo(): Promise<MemoryRepo> {
  if (!isDemo()) throw new Error("Demo-opslag is niet beschikbaar.");
  if (!g.__demoRepo) await resetDemo("demo");
  await g.__demoSeeded;
  return g.__demoRepo!;
}

export async function getRepo(): Promise<Repo> {
  if (isDemo()) return getDemoRepo();
  return new SupabaseRepo(await createServerSupabase(), await getWorkspaceId());
}
