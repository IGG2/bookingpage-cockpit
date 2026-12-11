import "server-only";
import { createHash, randomBytes } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import { isDemo } from "@/lib/env";
import type { IntakeItemIn, IntakeResult } from "@/lib/intake";
import { getRepo } from "./index";
import type { MemoryRepo } from "./memory-repo";

export type IntakeOutcome =
  | { kind: "ok"; result: IntakeResult }
  | { kind: "unauthorized" }
  | { kind: "invalid" }
  | { kind: "error" };

export const hashIntakeToken = (token: string) => createHash("sha256").update(token, "utf8").digest("hex");

/** Nieuwe sleutel: alleen hier zichtbaar; Cockpit bewaart alleen de hash. */
export function newIntakeToken() {
  const token = `bpi_${randomBytes(32).toString("base64url")}`;
  return { token, prefix: token.slice(0, 10), hash: hashIntakeToken(token) };
}

/**
 * Voert de intake uit voor de werkruimte die bij de sleutel hoort. Met een lege lijst controleert
 * dit alleen de sleutel (401 vs. 422). Productie: RPC met de publieke anon-sleutel, geen service-role.
 */
export async function runIntake(token: string, items: IntakeItemIn[]): Promise<IntakeOutcome> {
  try {
    if (isDemo()) {
      const r = ((await getRepo()) as MemoryRepo).intakeByHash(hashIntakeToken(token), items);
      if (r === "unauthorized") return { kind: "unauthorized" };
      if (r === "invalid_batch") return { kind: "invalid" };
      return { kind: "ok", result: r };
    }
    const sb = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, {
      auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    });
    const { data, error } = await sb.rpc("intake_prospects", { p_token: token, p_items: items });
    if (!error) return { kind: "ok", result: data as IntakeResult };
    if (error.code === "28000") return { kind: "unauthorized" };
    if (error.code?.startsWith("22")) return { kind: "invalid" };
    return { kind: "error" };
  } catch {
    return { kind: "error" };
  }
}
