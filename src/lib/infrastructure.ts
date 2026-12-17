/** Pure, shared parsing and capacity logic. No environment or provider secrets. */
export type Metric = { name: string; used: number | null; limit: number | null; unit: string; note?: string };
export type Service = { name: string; plan: string; url: string; costUsd: number | null; metrics: Metric[]; note?: string };
export type Project = { name: string; provider: string; category: "productie" | "demo" | "intern" | "archief" | "onbevestigd"; client?: string; costUsd: number | null };
export type Snapshot = { capturedAt: string; period: string; services: Service[]; projects: Project[] };
export type CapacityLevel = "unknown" | "normal" | "warning" | "high" | "critical";
export const capacity = (m: Metric): { percent: number | null; level: CapacityLevel } => {
  if (m.used === null || m.limit === null || !Number.isFinite(m.used) || !Number.isFinite(m.limit) || m.limit <= 0 || m.used < 0) return { percent: null, level: "unknown" };
  const percent = m.used / m.limit * 100;
  return { percent, level: percent >= 95 ? "critical" : percent >= 85 ? "high" : percent >= 70 ? "warning" : "normal" };
};
export function knownCost(items: { costUsd: number | null }[]) {
  const values = items.map(i => i.costUsd).filter((v): v is number => typeof v === "number" && Number.isFinite(v) && v >= 0);
  return { total: values.reduce((a, b) => a + b, 0), known: values.length, missing: items.length - values.length };
}
const category = ["productie", "demo", "intern", "archief", "onbevestigd"];
const obj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === "object" && !Array.isArray(v);
const str = (v: unknown): v is string => typeof v === "string" && v.length > 0 && v.length <= 500;
const num = (v: unknown): v is number | null => v === null || (typeof v === "number" && Number.isFinite(v) && v >= 0);
const optional = (v: unknown) => v === undefined || str(v);
const link = (v: unknown) => {
  if (!str(v)) return false;
  try { const u = new URL(v); return u.protocol === "https:" && !u.username && !u.password; } catch { return false; }
};
const metric = (v: unknown) => obj(v) && str(v.name) && num(v.used) && num(v.limit) && str(v.unit) && optional(v.note);
const service = (v: unknown) => obj(v) && str(v.name) && str(v.plan) && link(v.url) && num(v.costUsd) && optional(v.note) && Array.isArray(v.metrics) && v.metrics.length <= 100 && v.metrics.every(metric);
const project = (v: unknown) => obj(v) && str(v.name) && str(v.provider) && typeof v.category === "string" && category.includes(v.category) && num(v.costUsd) && optional(v.client);
export function parseSnapshot(raw: string | undefined): Snapshot | null {
  if (!raw || raw.length > 250000) return null;
  try {
    const v: unknown = JSON.parse(raw);
    if (!obj(v) || !str(v.capturedAt) || !Number.isFinite(Date.parse(v.capturedAt)) || !str(v.period) || !Array.isArray(v.services) || v.services.length > 50 || !v.services.every(service) || !Array.isArray(v.projects) || v.projects.length > 1000 || !v.projects.every(project)) return null;
    return v as Snapshot;
  } catch { return null; }
}
export const example: Snapshot = {
  capturedAt: "2026-01-01T12:00:00Z", period: "Fictieve voorbeeldperiode",
  services: [
    { name: "Supabase", plan: "Voorbeeld", url: "https://supabase.com/dashboard", costUsd: 0, metrics: [{name:"Projectslots",used:2,limit:2,unit:"projecten"},{name:"Database",used:300,limit:500,unit:"MB"}] },
    { name: "Vercel", plan: "Voorbeeld", url: "https://vercel.com/dashboard", costUsd: null, metrics: [{name:"Projectslots",used:12,limit:200,unit:"projecten"},{name:"Bandbreedte",used:null,limit:null,unit:"GB"}] },
    { name: "Better Stack", plan: "Voorbeeld", url: "https://betterstack.com", costUsd: 0, metrics: [{name:"Monitors",used:9,limit:10,unit:"monitors"}] },
    { name: "GitHub", plan: "Voorbeeld", url: "https://github.com", costUsd: 0, metrics: [{name:"Actions",used:7,limit:10,unit:"USD"}] },
  ],
  projects: [{name:"Voorbeeld booking",provider:"Vercel",category:"demo",client:"Voorbeeldklant",costUsd:null},{name:"Voorbeeld cockpit",provider:"Supabase",category:"intern",costUsd:0}],
};
