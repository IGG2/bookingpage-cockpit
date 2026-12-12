import "server-only";
import { createHash, randomBytes } from "node:crypto";
import { isDemo } from "@/lib/env";
import type { IntakeItemIn, IntakeReport, IntakeResult } from "@/lib/intake";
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

const COUNTS = ["ontvangen", "nieuw", "dubbel", "limiet", "resterend_vandaag"] as const;

/** Alleen bekende tellingen overnemen, met gecontroleerde types; al het andere wordt genegeerd. */
export function pickIntakeResult(body: unknown): IntakeResult | null {
  if (!body || typeof body !== "object") return null;
  const b = body as Record<string, unknown>;
  if (b.ok !== true || typeof b.dag !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(b.dag)) return null;
  const out = { dag: b.dag } as IntakeResult;
  for (const k of COUNTS) {
    const v = b[k];
    if (typeof v !== "number" || !Number.isInteger(v) || v < 0 || v > 10) return null;
    out[k] = v;
  }
  return out;
}

/** Vaste ingang naar de Supabase Edge Function in hetzelfde project. */
export const edgeIntakeUrl = (supabaseUrl: string) => `${supabaseUrl.replace(/\/+$/, "")}/functions/v1/prospect-intake`;

/**
 * Voert de intake uit voor de werkruimte die bij de sleutel hoort. Met een lege lijst zonder verslag controleert dit
 * alleen de sleutel (401 vs. 422); een lege lijst mét verslag is een run met nul aangeleverde prospects. Demo: lokaal in het geheugen. Productie: de Supabase Edge Function prospect-intake, met
 * alleen dezelfde beperkte bpi_-bearer; Vercel heeft geen database-credential voor deze route.
 */
export async function runIntake(token: string, items: IntakeItemIn[], fetcher: typeof fetch = fetch, report?: IntakeReport): Promise<IntakeOutcome> {
  try {
    if (isDemo()) {
      const r = ((await getRepo()) as MemoryRepo).intakeByHash(hashIntakeToken(token), items, new Date(), report);
      if (r === "unauthorized") return { kind: "unauthorized" };
      if (r === "invalid_batch") return { kind: "invalid" };
      return { kind: "ok", result: r };
    }
    const res = await fetcher(edgeIntakeUrl(process.env.NEXT_PUBLIC_SUPABASE_URL!), {
      method: "POST", redirect: "error", cache: "no-store", signal: AbortSignal.timeout(20_000),
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify(report ? { prospects: items, verslag: report } : { prospects: items }),
    });
    if (res.status === 401) return { kind: "unauthorized" };
    if (res.status === 422 || res.status === 400) return { kind: "invalid" };
    if (res.status !== 200) return { kind: "error" };
    const result = pickIntakeResult(await res.json().catch(() => null));
    return result ? { kind: "ok", result } : { kind: "error" };
  } catch {
    return { kind: "error" };
  }
}
