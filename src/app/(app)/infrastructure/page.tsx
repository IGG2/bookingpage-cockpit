import Link from "next/link";
import { liveCapacity, type LiveCapacity } from "@/integrations/capacity";
import { isDemo } from "@/lib/env";
import { createServerSupabase } from "@/lib/supabase/server";
import { capacity, example, knownCost, parseSnapshot, groupProjects, productLabels, productTypes, projectProductType, type CapacityLevel, type Metric, type Snapshot, type ProjectInventory, parseProjectInventory, mergeProjectInventory, projectKey, infrastructureAccess } from "@/lib/infrastructure";

export const dynamic = "force-dynamic";
const labels: Record<CapacityLevel, string> = { unknown:"Onbekend", normal:"Gezond", warning:"Let op", high:"Hoog", critical:"Kritiek" };
const colors: Record<CapacityLevel, string> = {unknown:"bg-slate-300",normal:"bg-emerald-500",warning:"bg-amber-400",high:"bg-orange-500",critical:"bg-red-600"};
const fmt = (n: number | null) => n === null ? "–" : n.toLocaleString("nl-NL", {maximumFractionDigits: 3});
const usd = (n: number | null) => n === null ? "Niet gemeten" : n.toLocaleString("nl-NL",{style:"currency",currency:"USD"});
function Usage({m}: {m: Metric}) {
  const {percent,level}=capacity(m);
  return <div className="space-y-1.5">
    <div className="flex justify-between gap-3 text-sm"><span>{m.name}</span><span className="text-right tabular-nums">{fmt(m.used)} / {fmt(m.limit)} {m.unit}</span></div>
    <div className="h-2 rounded-full bg-slate-100 overflow-hidden" role="img" aria-label={percent === null ? "Capaciteit onbekend" : percent.toFixed(1)+" procent gebruikt"}>
      <div className={"h-full rounded-full "+colors[level]} style={{width: percent === null ? "0%" : Math.min(percent,100)+"%"}}/>
    </div>
    <div className="flex justify-between text-xs text-muted"><span>{labels[level]}{m.note ? " · "+m.note : ""}</span><span>{percent === null ? "–" : percent.toFixed(1)+"%"}{percent !== null && m.limit !== null && m.used !== null ? " · vrij "+fmt(Math.max(0,m.limit-m.used)) : ""}</span></div>
  </div>;
}
async function getInfrastructure(): Promise<{snapshot: Snapshot | null; projectInventory: ProjectInventory | null; live: LiveCapacity[]} | null> {
  const access=await infrastructureAccess(isDemo(),process.env.VERCEL_ENV,process.env.INFRA_OWNER_USER_ID,async()=>{
    const sb=await createServerSupabase();
    const {data,error}=await sb.auth.getUser();
    return error?null:data.user;
  });
  if (access==="demo") return {snapshot:example,projectInventory:null,live:await liveCapacity(true)};
  if (access!=="owner") return null;
  return {snapshot:parseSnapshot(process.env.INFRA_SNAPSHOT_JSON),projectInventory:parseProjectInventory(process.env.INFRA_VERCEL_INVENTORY_JSON),live:await liveCapacity(false)};
}
export default async function InfrastructurePage({searchParams}: {searchParams: Promise<{category?: string;product?:string;account?:string}>}) {
  const data=await getInfrastructure();
  const live=data?.live??[];
  const snapshot=data?.snapshot??null;
  const demo=isDemo();
  const query=await searchParams;
  const filter=query.category ?? "alles";
  const product=productTypes.find(t=>t===query.product)??"alles";
  const account=query.account??"alles";
  const projectHref=(category:string,kind:string,scope=account)=>{const q=new URLSearchParams(); if(category!=="alles") q.set("category",category); if(kind!=="alles") q.set("product",kind); if(scope!=="alles") q.set("account",scope); return "/infrastructure"+(q.size?"?"+q.toString():"");};
  const categories=["alles","productie","demo","staging","intern","archief","onbevestigd"];
  if (!data) return <div className="space-y-4"><Link href="/koppelingen" className="text-sm text-accent">← Koppelingen</Link><h1 className="large-title">Infrastructure &amp; Usage</h1><div className="card">Geen beschikbare infrastructuurgegevens. Alleen de ingestelde eigenaar kan een geldige inventarisatie bekijken.</div></div>;
  const inventory=snapshot??{capturedAt:"",period:"Geen handmatige momentopname",services:[],projects:[]};
  const projects=mergeProjectInventory(inventory.projects,data.projectInventory);
  const accounts=Array.from(new Set(projects.flatMap(p=>p.account?[p.account]:[]))).sort();
  const projectList=projects.filter(p=>(!categories.includes(filter)||filter==="alles"||p.category===filter)&&(product==="alles"||projectProductType(p)===product)&&(account==="alles"||p.account===account));
  const groups=groupProjects(projectList);
  const costs=knownCost(inventory.services);
  const alerts=inventory.services.flatMap(s=>s.metrics.map(m=>({service:s.name,m,...capacity(m)}))).filter(a=>a.percent!==null&&a.percent>=70).sort((a,b)=>(b.percent??0)-(a.percent??0));
  const stale=!!snapshot&&!demo&&Date.now()-Date.parse(snapshot.capturedAt)>24*3600000;
  const clients=Array.from(new Set(projects.flatMap(p=>p.client?[p.client]:[])));
  return <div className="space-y-5">
    <Link href="/koppelingen" className="text-sm text-accent">← Koppelingen</Link>
    <div className="flex flex-wrap items-start justify-between gap-3">
      <div><h1 className="large-title">Infrastructure &amp; Usage</h1><p className="text-sm text-muted">Capaciteit, projecten en kosten · {inventory.period}</p></div>
      <Link className="btn-ghost" href="/infrastructure">Opnieuw laden</Link>
    </div>
    <section className="card space-y-3" aria-labelledby="live-capacity-heading">
      <h2 id="live-capacity-heading" className="font-semibold">Actuele projectcapaciteit</h2>
      <p className="text-xs text-muted">{demo?"Fictieve gegevens; geen providerverbinding.":"Read-only meting bij openen; limieten zijn handmatig geconfigureerd. Alleen projecttellingen, geen automatisch gemeten databank- of verkeersquota."}</p>
      {live.length===0?<p className="text-sm text-muted">Live meting nog niet ingesteld.</p>:<div className="grid md:grid-cols-2 gap-3">{live.map(item=><article key={item.provider} className="rounded-xl border border-slate-200 p-3 space-y-3">
        <div className="flex flex-wrap justify-between gap-2"><h3 className="font-medium">{item.provider}</h3><span className="text-xs text-muted">{demo?"Demo":item.status==="ok"?"Actueel":item.status==="unconfigured"?"Niet gekoppeld":"Niet beschikbaar"}</span></div>
        <Usage m={item.metric}/>
        {item.staging&&<p className="text-sm">Staging: <strong>{item.staging}</strong></p>}
        <p className="text-xs text-muted">{item.note}</p>
        {item.observedAt&&!demo&&<p className="text-xs text-muted">Gemeten: {new Date(item.observedAt).toLocaleString("nl-NL",{timeZone:"America/Paramaribo"})} (SR)</p>}
      </article>)}</div>}
    </section>
    <div className={"rounded-xl border p-3 text-sm "+(stale?"border-amber-300 bg-amber-50":"border-slate-200 bg-white")}>
      <strong>{demo?"Demodata — geen echte accountgegevens":stale?"Verouderde momentopname":snapshot?"Gecontroleerde momentopname":"Geen handmatige momentopname"}</strong>{!demo&&snapshot&&<> · {new Date(snapshot.capturedAt).toLocaleString("nl-NL",{timeZone:"America/Paramaribo"})} (SR)</>}
      <p className="mt-1 text-muted">Overige quota komen uit de handmatige momentopname; projectclassificatie heeft een afzonderlijke controledatum. Onbekende hoeveelheden en kosten zijn niet als nul gerekend.</p>
    </div>
    <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
      {[["Systemen",snapshot?String(inventory.services.length):"–"],["Projecten",snapshot||data.projectInventory?String(projects.length):"–"],["Waarschuwingen",snapshot?String(alerts.length):"–"],["Bekende kosten",costs.known?usd(costs.total):"Niet gemeten"]].map(([label,value])=><div key={label} className="card"><p className="text-xs text-muted">{label}</p><p className="text-xl font-semibold">{value}</p>{label==="Bekende kosten"&&<p className="text-xs text-muted">{costs.missing} systemen zonder kostenmeting</p>}</div>)}
    </div>
    <section className="card space-y-3"><h2 className="font-semibold">Capaciteitsmeldingen</h2><p className="text-xs text-muted">Momentopname: 70% let op · 85% hoog · 95% kritiek. Actuele projectdrempels staan bovenaan; geen pushmelding ingesteld.</p>
      {alerts.length===0?<p className="text-sm">{snapshot?"Geen gemeten drempels overschreden.":"Geen handmatige meting beschikbaar."}</p>:alerts.map(a=><div key={a.service+a.m.name} className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 p-2 text-sm"><span>{a.service} · {a.m.name}</span><span className="font-semibold">{labels[a.level]} · {a.percent?.toFixed(1)}%</span></div>)}
    </section>
    <section className="grid md:grid-cols-2 gap-3">{inventory.services.map(s=><article className="card space-y-4" key={s.name}>
      <div className="flex justify-between gap-2"><div><a href={s.url} target="_blank" rel="noopener noreferrer" className="font-semibold text-accent">{s.name} ↗</a><p className="text-xs text-muted">{s.plan}</p></div><p className="text-sm">{usd(s.costUsd)}</p></div>
      {s.metrics.length?s.metrics.map(m=><Usage key={m.name} m={m}/>):<p className="text-sm text-muted">Geen capaciteitsmeting beschikbaar.</p>}
      {s.note&&<p className="text-xs text-muted">{s.note}</p>}
    </article>)}</section>
    <section className="card space-y-3"><h2 className="font-semibold">Projectinventaris</h2>
      <p className="text-xs text-muted">{data.projectInventory? "Projectclassificatie gecontroleerd: "+new Date(data.projectInventory.capturedAt).toLocaleString("nl-NL",{timeZone:"America/Paramaribo"})+" (SR).":"Geen afzonderlijke geverifieerde projectclassificatie geladen."} Labels beschrijven het gebruiksdoel, niet de technische data-isolatie of live-status.</p>
      <nav aria-label="Filter account" className="flex flex-wrap gap-2">{["alles",...accounts].map(a=><Link key={a} href={projectHref(filter,product,a)} aria-current={account===a?"page":undefined} className={"pill "+(account===a?"bg-accent! text-white!":"")}>{a==="alles"?"Alle accounts":a}</Link>)}</nav>
      <nav aria-label="Filter projecttype" className="flex flex-wrap gap-2">{categories.map(c=><Link key={c} href={projectHref(c,product)} aria-current={filter===c?"page":undefined} className={"pill "+(filter===c?"bg-accent! text-white!":"")}>{c}</Link>)}</nav>
      <nav aria-label="Filter producttype" className="flex flex-wrap gap-2">{(["alles",...productTypes] as const).map(t=><Link key={t} href={projectHref(filter,t)} aria-current={product===t?"page":undefined} className={"pill "+(product===t?"bg-accent! text-white!":"")}>{t==="alles"?"Alle producten":productLabels[t]}</Link>)}</nav>
      <p className="text-xs text-muted">Gegroepeerd per product; een expliciete privéclassificatie heeft voorrang. Onduidelijke projecten blijven onbevestigd.</p>
      {groups.map(g=><div className="space-y-2" key={g.type}><h3 className="font-semibold text-sm">{g.label} <span className="text-muted font-normal">({g.projects.length})</span></h3>
        <div className="overflow-x-auto"><table aria-label={g.label} className="w-full text-sm text-left"><thead className="text-xs text-muted"><tr><th className="py-2">Project</th><th>Systeem</th><th>Account</th><th>Classificatie</th><th>Klant</th><th>Kosten</th></tr></thead><tbody>{g.projects.map(p=><tr key={projectKey(p)} className="border-t border-slate-100"><td className="py-2 pr-4 font-medium">{p.url?<a className="text-accent" href={p.url} target="_blank" rel="noopener noreferrer">{p.name}</a>:p.name}</td><td className="pr-4">{p.provider}</td><td className="pr-4">{p.account??"–"}</td><td className="pr-4">{p.category}</td><td className="pr-4">{p.client??"–"}</td><td>{usd(p.costUsd)}</td></tr>)}</tbody></table></div>
      </div>)}
      {!groups.length&&<p className="py-3 text-sm text-muted">Geen projecten in deze selectie.</p>}
    </section>
    <section className="card space-y-3"><h2 className="font-semibold">Kosten per klant</h2><p className="text-xs text-muted">Alleen rechtstreeks gemeten klantkosten; gedeelde kosten worden niet zomaar verdeeld.</p>{clients.length===0?<p className="text-sm text-muted">Geen klantkoppelingen.</p>:clients.map(c=>{const a=knownCost(projects.filter(p=>p.client===c));return <div key={c} className="flex justify-between gap-2 border-t border-slate-100 pt-2 text-sm"><span>{c}</span><span>{a.known?usd(a.total):"Niet gemeten"} · {a.missing} onbekend</span></div>})}</section>
  </div>;
}
