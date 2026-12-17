import Link from "next/link";
import { isDemo } from "@/lib/env";
import { createServerSupabase } from "@/lib/supabase/server";
import { capacity, example, knownCost, parseSnapshot, type CapacityLevel, type Metric, type Snapshot } from "@/lib/infrastructure";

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
async function getSnapshot(): Promise<Snapshot | null> {
  if (isDemo()) return example;
  const owner = process.env.INFRA_OWNER_USER_ID;
  if (!owner) return null;
  const sb = await createServerSupabase();
  const {data,error} = await sb.auth.getUser();
  if (error || !data.user || data.user.id !== owner) return null;
  return parseSnapshot(process.env.INFRA_SNAPSHOT_JSON);
}
export default async function InfrastructurePage({searchParams}: {searchParams: Promise<{category?: string}>}) {
  const snapshot=await getSnapshot();
  const demo=isDemo();
  const filter=(await searchParams).category ?? "alles";
  const categories=["alles","productie","demo","intern","archief","onbevestigd"];
  if (!snapshot) return <div className="space-y-4"><Link href="/koppelingen" className="text-sm text-accent">← Koppelingen</Link><h1 className="large-title">Infrastructure &amp; Usage</h1><div className="card">Geen beschikbare infrastructuurgegevens. Alleen de ingestelde eigenaar kan een geldige inventarisatie bekijken.</div></div>;
  const projectList=snapshot.projects.filter(p=>!categories.includes(filter)||filter==="alles"||p.category===filter);
  const costs=knownCost(snapshot.services);
  const alerts=snapshot.services.flatMap(s=>s.metrics.map(m=>({service:s.name,m,...capacity(m)}))).filter(a=>a.percent!==null&&a.percent>=70).sort((a,b)=>(b.percent??0)-(a.percent??0));
  const stale=!demo&&Date.now()-Date.parse(snapshot.capturedAt)>24*3600000;
  const clients=Array.from(new Set(snapshot.projects.flatMap(p=>p.client?[p.client]:[])));
  return <div className="space-y-5">
    <Link href="/koppelingen" className="text-sm text-accent">← Koppelingen</Link>
    <div className="flex flex-wrap items-start justify-between gap-3">
      <div><h1 className="large-title">Infrastructure &amp; Usage</h1><p className="text-sm text-muted">Capaciteit, projecten en kosten · {snapshot.period}</p></div>
      <Link className="btn-ghost" href="/infrastructure">Opnieuw laden</Link>
    </div>
    <div className={"rounded-xl border p-3 text-sm "+(stale?"border-amber-300 bg-amber-50":"border-slate-200 bg-white")}>
      <strong>{demo?"Demodata — geen echte accountgegevens":stale?"Verouderde momentopname":"Gecontroleerde momentopname"}</strong>{!demo&&<> · {new Date(snapshot.capturedAt).toLocaleString("nl-NL",{timeZone:"America/Paramaribo"})} (SR)</>}
      <p className="mt-1 text-muted">Geen automatische providerverversing ingesteld. Onbekende hoeveelheden en kosten zijn niet als nul gerekend.</p>
    </div>
    <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
      {[["Systemen",String(snapshot.services.length)],["Projecten",String(snapshot.projects.length)],["Waarschuwingen",String(alerts.length)],["Bekende kosten",costs.known?usd(costs.total):"Niet gemeten"]].map(([label,value])=><div key={label} className="card"><p className="text-xs text-muted">{label}</p><p className="text-xl font-semibold">{value}</p>{label==="Bekende kosten"&&<p className="text-xs text-muted">{costs.missing} systemen zonder kostenmeting</p>}</div>)}
    </div>
    <section className="card space-y-3"><h2 className="font-semibold">Capaciteitsmeldingen</h2><p className="text-xs text-muted">Drempels: 70% let op · 85% hoog · 95% kritiek. Meldingen verschijnen hier; geen pushmelding ingesteld.</p>
      {alerts.length===0?<p className="text-sm">Geen gemeten drempels overschreden.</p>:alerts.map(a=><div key={a.service+a.m.name} className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 p-2 text-sm"><span>{a.service} · {a.m.name}</span><span className="font-semibold">{labels[a.level]} · {a.percent?.toFixed(1)}%</span></div>)}
    </section>
    <section className="grid md:grid-cols-2 gap-3">{snapshot.services.map(s=><article className="card space-y-4" key={s.name}>
      <div className="flex justify-between gap-2"><div><a href={s.url} target="_blank" rel="noopener noreferrer" className="font-semibold text-accent">{s.name} ↗</a><p className="text-xs text-muted">{s.plan}</p></div><p className="text-sm">{usd(s.costUsd)}</p></div>
      {s.metrics.length?s.metrics.map(m=><Usage key={m.name} m={m}/>):<p className="text-sm text-muted">Geen capaciteitsmeting beschikbaar.</p>}
      {s.note&&<p className="text-xs text-muted">{s.note}</p>}
    </article>)}</section>
    <section className="card space-y-3"><h2 className="font-semibold">Projectinventaris</h2>
      <nav aria-label="Filter projecttype" className="flex flex-wrap gap-2">{categories.map(c=><Link key={c} href={c==="alles"?"/infrastructure":"/infrastructure?category="+c} aria-current={filter===c?"page":undefined} className={"pill "+(filter===c?"bg-accent! text-white!":"")}>{c}</Link>)}</nav>
      <div className="overflow-x-auto"><table className="w-full text-sm text-left"><thead className="text-xs text-muted"><tr><th className="py-2">Project</th><th>Systeem</th><th>Type</th><th>Klant</th><th>Kosten</th></tr></thead><tbody>{projectList.map(p=><tr key={p.provider+p.name} className="border-t border-slate-100"><td className="py-2 pr-4 font-medium">{p.name}</td><td className="pr-4">{p.provider}</td><td className="pr-4">{p.category}</td><td className="pr-4">{p.client??"–"}</td><td>{usd(p.costUsd)}</td></tr>)}</tbody></table>{!projectList.length&&<p className="py-3 text-sm text-muted">Geen projecten in deze categorie.</p>}</div>
    </section>
    <section className="card space-y-3"><h2 className="font-semibold">Kosten per klant</h2><p className="text-xs text-muted">Alleen rechtstreeks gemeten klantkosten; gedeelde kosten worden niet zomaar verdeeld.</p>{clients.length===0?<p className="text-sm text-muted">Geen klantkoppelingen.</p>:clients.map(c=>{const a=knownCost(snapshot.projects.filter(p=>p.client===c));return <div key={c} className="flex justify-between gap-2 border-t border-slate-100 pt-2 text-sm"><span>{c}</span><span>{a.known?usd(a.total):"Niet gemeten"} · {a.missing} onbekend</span></div>})}</section>
  </div>;
}
