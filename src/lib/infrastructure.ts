/** Pure, shared parsing and capacity logic. No environment or provider secrets. */
export type Metric = { name: string; used: number | null; limit: number | null; unit: string; note?: string };
export type Service = { name: string; plan: string; url: string; costUsd: number | null; metrics: Metric[]; note?: string };
export const productTypes = ["webshop","bookingpage","website","offertes","platform","overig","onbevestigd"] as const;
export type ProductType = (typeof productTypes)[number];
export const productLabels: Record<ProductType,string> = {webshop:"Webshops",bookingpage:"Bookingpages",website:"Websites",offertes:"Offertesystemen",platform:"Interne systemen & platforms",overig:"Overige projecten",onbevestigd:"Nog te classificeren"};
export type Project = { productType?: ProductType; name: string; provider: string; account?: string; url?: string; category: "productie" | "demo" | "staging" | "intern" | "archief" | "onbevestigd"; client?: string; costUsd: number | null };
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
const category = ["productie", "demo", "staging", "intern", "archief", "onbevestigd"];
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
export function projectProductType(p: Project): ProductType {
  if (p.productType) return p.productType;
  const tokens = p.name.toLowerCase().split(/[^a-z0-9]+/);
  if (tokens.includes("webshop") || tokens.includes("ecommerce")) return "webshop";
  if (tokens.includes("offerte") || tokens.includes("offertes") || tokens.includes("quotation")) return "offertes";
  if (tokens.includes("cockpit") || tokens.includes("platform") || tokens.includes("wfm") || tokens.includes("hrm")) return "platform";
  if (tokens.some(t=>["booking","bookingpage","bookingpages"].includes(t))) return "bookingpage";
  if (tokens.includes("website") || tokens.includes("marketing")) return "website";
  return "onbevestigd";
}
export function groupProjects(projects: Project[]) {
  return productTypes.map(type=>({type,label:productLabels[type],projects:projects.filter(p=>projectProductType(p)===type)})).filter(g=>g.projects.length>0);
}
const project = (v: unknown) => obj(v) && str(v.name) && str(v.provider) && typeof v.category === "string" && category.includes(v.category) && num(v.costUsd) && optional(v.client) && optional(v.account) && (v.url===undefined || link(v.url)) && (v.productType === undefined || (typeof v.productType === "string" && productTypes.some(type=>type===v.productType)));
export function parseSnapshot(raw: string | undefined): Snapshot | null {
  if (!raw || raw.length > 250000) return null;
  try {
    const v: unknown = JSON.parse(raw);
    if (!obj(v) || !str(v.capturedAt) || !Number.isFinite(Date.parse(v.capturedAt)) || !str(v.period) || !Array.isArray(v.services) || v.services.length > 50 || !v.services.every(service) || !Array.isArray(v.projects) || v.projects.length > 1000 || !v.projects.every(project)) return null;
    return v as Snapshot;
  } catch { return null; }
}
export type ProjectInventory = { capturedAt: string; projects: Project[] };
export const projectKey = (p: Project) => JSON.stringify([p.provider,p.account??"",p.name]);
export function parseProjectInventory(raw: string | undefined): ProjectInventory | null {
  if (!raw || raw.length > 250000) return null;
  try {
    const v: unknown=JSON.parse(raw);
    if (!obj(v) || !str(v.capturedAt) || !Number.isFinite(Date.parse(v.capturedAt)) || !Array.isArray(v.projects) || v.projects.length>1000 || !v.projects.length || !v.projects.every(p=>project(p)&&p.provider==="Vercel"&&str(p.account)&&p.productType!==undefined&&p.url!==undefined&&link(p.url))) return null;
    const items=v.projects as Project[];
    if (new Set(items.map(projectKey)).size!==items.length) return null;
    return {capturedAt:v.capturedAt,projects:items};
  } catch { return null; }
}
/** Explicit inventory adds classifications; preserve unverified entries and previously measured costs. */
export function mergeProjectInventory(previous: Project[], overlay: ProjectInventory | null): Project[] {
  if (!overlay) return previous;
  const used=new Set<number>();
  const verified=overlay.projects.map(p=>{
    const exact=previous.map((old,i)=>({old,i})).filter(({old})=>projectKey(old)===projectKey(p));
    const legacy=previous.map((old,i)=>({old,i})).filter(({old})=>old.provider===p.provider&&old.name===p.name&&!old.account);
    const uniqueOverlay=overlay.projects.filter(other=>other.provider===p.provider&&other.name===p.name).length===1;
    const found=exact.length===1?exact[0]:exact.length===0&&legacy.length===1&&uniqueOverlay?legacy[0]:undefined;
    if (!found || used.has(found.i)) return p;
    used.add(found.i);
    return {...found.old,...p,costUsd:found.old.costUsd,client:found.old.client};
  });
  return [...verified,...previous.filter((_,i)=>!used.has(i))];
}
/** No auth, snapshot parsing or provider access in non-production. */
export async function infrastructureAccess(demo: boolean, deployment: string|undefined, owner: string|undefined, getUser:()=>Promise<{id:string}|null>): Promise<"demo"|"owner"|"denied"> {
  if (demo) return "demo";
  if (deployment!=="production" || !owner) return "denied";
  try { return (await getUser())?.id===owner?"owner":"denied"; } catch { return "denied"; }
}
export const example: Snapshot = {
  capturedAt: "2026-01-01T12:00:00Z", period: "Fictieve voorbeeldperiode",
  services: [
    { name: "Supabase", plan: "Voorbeeld", url: "https://supabase.com/dashboard", costUsd: 0, metrics: [{name:"Projectslots",used:2,limit:2,unit:"projecten"},{name:"Database",used:300,limit:500,unit:"MB"}] },
    { name: "Vercel", plan: "Voorbeeld", url: "https://vercel.com/dashboard", costUsd: null, metrics: [{name:"Projectslots",used:12,limit:200,unit:"projecten"},{name:"Bandbreedte",used:null,limit:null,unit:"GB"}] },
    { name: "Better Stack", plan: "Voorbeeld", url: "https://betterstack.com", costUsd: 0, metrics: [{name:"Monitors",used:9,limit:10,unit:"monitors"}] },
    { name: "GitHub", plan: "Voorbeeld", url: "https://github.com", costUsd: 0, metrics: [{name:"Actions",used:7,limit:10,unit:"USD"}] },
  ],
  projects: [{name:"Voorbeeld booking",provider:"Vercel",category:"demo",productType:"bookingpage",client:"Voorbeeldklant",costUsd:null},{name:"Voorbeeld cockpit",provider:"Supabase",category:"intern",productType:"platform",costUsd:0},{name:"Voorbeeld winkel",provider:"Vercel",category:"demo",productType:"webshop",costUsd:null},{name:"Voorbeeld website",provider:"Vercel",category:"demo",productType:"website",costUsd:null},{name:"Voorbeeld staging",provider:"Vercel",account:"Voorbeeld A",category:"staging",productType:"bookingpage",costUsd:null},{name:"Voorbeeld productie",provider:"Vercel",account:"Voorbeeld B",category:"productie",productType:"platform",costUsd:null}],
};
