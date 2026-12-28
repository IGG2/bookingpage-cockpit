import "server-only";
import type { Metric } from "@/lib/infrastructure";

export type LiveCapacity = {
  provider: "Vercel" | "Supabase";
  status: "ok" | "unconfigured" | "unavailable";
  metric: Metric;
  observedAt: string | null;
  note: string;
  staging?: "actief" | "gepauzeerd" | "status controleren" | "niet aangetroffen";
};
type Read = (url: string, init: RequestInit) => Promise<Response>;
type Config = { token?: string; scope?: string; limit?: number | null };
const record = (v: unknown): v is Record<string, unknown> =>
  !!v && typeof v === "object" && !Array.isArray(v);
const safeLimit = (value: string | undefined): number | null => {
  if (!value || !/^\d+$/.test(value)) return null;
  const n = Number(value);
  return Number.isSafeInteger(n) && n > 0 ? n : null;
};
const validLimit = (n: number | null | undefined) => typeof n === "number" && Number.isSafeInteger(n) && n > 0 ? n : null;
const base = (provider: LiveCapacity["provider"], c: Config, status: LiveCapacity["status"], note: string, used: number | null = null): LiveCapacity => ({
  provider, status, observedAt: status === "ok" ? new Date().toISOString() : null, note,
  metric: {name: provider === "Supabase" ? "Actieve projecten in organisatie" : "Projectplaatsen", used, limit: provider==="Supabase" ? null : validLimit(c.limit), unit: "projecten"},
});
async function readJson(read: Read, url: URL, token: string, signal: AbortSignal): Promise<unknown> {
  // Vaste provider-origin, geen redirects, geen cache of logging van token/response.
  const res = await read(url.toString(), {method:"GET", headers:{Authorization:`Bearer ${token}`, Accept:"application/json"}, cache:"no-store", redirect:"error", signal});
  if (!res.ok) throw new Error("Provider niet beschikbaar");
  return await res.json() as unknown;
}

export async function readVercelCapacity(c: Config, read: Read = fetch): Promise<LiveCapacity> {
  const note = "Projecttelling voor het ingestelde team (volledige team-leestoegang vereist), inclusief gepauzeerde projecten. Limiet is afzonderlijk geconfigureerd.";
  if (!c.token || !c.scope) return base("Vercel", c, "unconfigured", "Read-only teamkoppeling ontbreekt.");
  try {
    const ids = new Set<string>();
    const cursors = new Set<string>();
    const signal = AbortSignal.timeout(8000);
    let cursor: string | undefined;
    for (let page = 0; page < 20; page++) {
      const url = new URL("https://api.vercel.com/v10/projects");
      url.searchParams.set("teamId", c.scope);
      url.searchParams.set("limit", "100");
      if (cursor) url.searchParams.set("from", cursor);
      const payload = await readJson(read,url,c.token,signal);
      if (!record(payload) || !Array.isArray(payload.projects) || !record(payload.pagination) || !("count" in payload.pagination) || payload.pagination.count !== payload.projects.length) throw new Error("Onvolledige pagina");
      for (const p of payload.projects) {
        if (!record(p) || typeof p.id !== "string" || !p.id || p.accountId !== c.scope || ids.has(p.id)) throw new Error("Onbetrouwbare telling");
        ids.add(p.id);
      }
      const next = payload.pagination.next;
      if (next === null || next === undefined) {
        if (next===undefined && payload.projects.length===100) throw new Error("Paginering ontbreekt");
        return base("Vercel",c,"ok",note,ids.size);
      }
      if ((typeof next !== "string" && typeof next !== "number") || !String(next) || cursors.has(String(next))) throw new Error("Ongeldige paginering");
      cursor = String(next); cursors.add(cursor);
    }
    throw new Error("Paginering niet voltooid");
  } catch { return base("Vercel",c,"unavailable","Live telling mislukt. Geen onvolledige telling of oude waarde als actueel weergegeven."); }
}

export async function readSupabaseCapacity(c: Config, read: Read = fetch): Promise<LiveCapacity> {
  const note = "Niet-gepauzeerde projecten binnen de ingestelde organisatie. Vrije accountbrede Free-slots zijn niet vastgesteld.";
  if (!c.token || !c.scope) return base("Supabase",c,"unconfigured","Read-only organisatiekoppeling ontbreekt.");
  try {
    const payload = await readJson(read,new URL("https://api.supabase.com/v1/projects"),c.token,AbortSignal.timeout(8000));
    if (!Array.isArray(payload)) throw new Error("Ongeldig antwoord");
    const ids = new Set<string>();
    let used = 0;
    let staged: LiveCapacity["staging"] = "niet aangetroffen";
    for (const p of payload) {
      if (!record(p) || typeof p.ref !== "string" || typeof p.organization_slug !== "string" || typeof p.status !== "string" || !p.status || typeof p.name !== "string") throw new Error("Onvolledige projectdata");
      if (p.organization_slug !== c.scope) continue;
      if (ids.has(p.ref)) throw new Error("Dubbel project");
      ids.add(p.ref);
      if (!["ACTIVE_HEALTHY","ACTIVE_UNHEALTHY","COMING_UP","GOING_DOWN","INACTIVE","REMOVED","RESTORING","UPGRADING","PAUSING","RESUMING"].includes(p.status)) throw new Error("Onbekende projectstatus");
      if (p.status === "REMOVED") continue;
      if (p.status !== "INACTIVE") used++;
      if (p.name === "bp-platform-staging") {
        if (staged !== "niet aangetroffen") throw new Error("Dubbele staging");
        staged = p.status === "INACTIVE" ? "gepauzeerd" : p.status === "ACTIVE_HEALTHY" ? "actief" : "status controleren";
      }
    }
    if (!ids.size) throw new Error("Organisatie niet aantoonbaar toegankelijk");
    return {...base("Supabase",c,"ok",note,used),staging:staged};
  } catch { return base("Supabase",c,"unavailable","Live telling mislukt. Controleer de read-only scope; capaciteit onbekend."); }
}

export const demoCapacity: LiveCapacity[] = [
  {...base("Vercel",{limit:200},"ok","Fictieve meting — geen provideraanroep.",12),observedAt:null},
  {...base("Supabase",{},"ok","Fictieve meting — geen provideraanroep.",2),observedAt:null,staging:"niet aangetroffen"},
];
/** Alleen aanroepen NA server-side eigenaarscontrole. Preview en demo mogen nooit providers aanspreken. */
export async function liveCapacity(demo: boolean, env: Record<string, string | undefined> = process.env, read: Read = fetch): Promise<LiveCapacity[]> {
  if (demo) return demoCapacity;
  if (env.VERCEL_ENV !== "production" || env.INFRA_LIVE_ENABLED !== "1") return [];
  return Promise.all([
    readVercelCapacity({token:env.INFRA_VERCEL_READ_TOKEN,scope:env.INFRA_VERCEL_TEAM_ID,limit:safeLimit(env.INFRA_VERCEL_PROJECT_LIMIT)},read),
    readSupabaseCapacity({token:env.INFRA_SUPABASE_READ_TOKEN,scope:env.INFRA_SUPABASE_ORG_SLUG},read),
  ]);
}
