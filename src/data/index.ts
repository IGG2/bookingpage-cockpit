import "server-only";
import { isDemo } from "@/lib/env";
import { createServerSupabase, getWorkspaceId } from "@/lib/supabase/server";
import { seedCustomerDossier, seedDemo, seedWerkdag } from "./demo-seed";
import { MemoryRepo, emptyStore } from "./memory-repo";
import type { Repo } from "./repo";
import { SupabaseRepo } from "./supabase-repo";

const g = globalThis as unknown as { __demoRepo?: MemoryRepo; __demoSeeded?: Promise<void> };

/** In demo-modus één gedeelde in-memory store (overleeft hot reload). */
export async function resetDemo(mode: "empty" | "demo" | "werkdag" | "klantdossier") {
  g.__demoRepo = new MemoryRepo(emptyStore());
  g.__demoSeeded = mode === "demo" ? seedDemo(g.__demoRepo) : mode === "werkdag" ? seedWerkdag(g.__demoRepo)
    : mode === "klantdossier" ? seedCustomerDossier(g.__demoRepo) : Promise.resolve();
  await g.__demoSeeded;
}

export async function getRepo(): Promise<Repo> {
  if (isDemo()) {
    if (!g.__demoRepo) await resetDemo(process.env.COCKPIT_DEMO_SCENARIO === "klantdossier" ? "klantdossier" : "demo");
    await g.__demoSeeded;
    return g.__demoRepo!;
  }
  return new SupabaseRepo(await createServerSupabase(), await getWorkspaceId());
}
