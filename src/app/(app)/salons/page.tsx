import {SectionNav} from "@/components/ui/SectionNav";
import {salon} from "@/data/salons";
import Link from "next/link";
import {BOOKING_PLAN_IDS} from "@/lib/pricing";
import {configure} from "./action";

function Out(){return <svg aria-hidden="true" className="ml-1 inline-block h-4 w-4" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round"><path d="M3 13 13 3M4 3h9v9"/></svg>}
export const dynamic="force-dynamic";
const amount=(n:number)=>"SRD "+(n/100).toLocaleString("nl-NL",{maximumFractionDigits:2});
export default async function Salons({searchParams}:{searchParams:Promise<{resultaat?:string}>}){
 const {resultaat}=await searchParams;
 const info=await salon().catch(()=>undefined);
 const nav=<SectionNav section="Uitvoering"/>;
 if(!info)return <div className="space-y-5">{nav}<section className="card"><h1 className="card-title">Salons</h1><p>{info===null?"Geen salon gekoppeld voor dit account en deze omgeving.":"De salon reageert niet. Controleer de koppeling en probeer opnieuw."}</p><Link href="/projecten" className="btn-ghost mt-4">Naar projecten</Link></section></div>;
 const {snapshot:s,current,project,origin,contact}=info,{plans,extras}=current.book;
 const active=plans[s.plan];
 return <div className="space-y-5">{nav}
 <header className="flex flex-wrap items-center justify-between gap-3"><div><p className="text-sm text-muted">{s.stage==="staging"?"Testomgeving":"Productie"} · {active.name} · v{s.version}</p><h1 className="text-3xl font-semibold tracking-tight">{s.name}</h1></div>
 <div className="flex flex-wrap gap-2"><a className="btn-ghost" href={origin} target="_blank" rel="noreferrer">Klantportaal<Out/></a><a className="btn-primary" href={origin+"/beheer"} target="_blank" rel="noreferrer">Salonbeheer<Out/></a></div></header>
 {resultaat&&<p className="card" role="status">{resultaat==="bewaard"?"Saloninstellingen opgeslagen.":resultaat==="conflict"?"Controleer de actuele versie, de prijzen en het aantal actieve agenda’s.":"Wijziging geweigerd. Controleer de actuele instellingen."}</p>}
 <section className="card"><h2 className="card-title">Afspraken · {s.month}</h2>
 <dl className="grid grid-cols-2 gap-5 sm:grid-cols-3 lg:grid-cols-6">{[["Gepland",s.confirmed],["Afgerond",s.completed],["Geannuleerd",s.cancelled],["Niet verschenen",s.noshow],["Bezetting",s.occupancy+"%"],["Agenda’s",s.active+" / "+s.calendars]].map(([k,v])=><div key={k}><dt className="text-sm text-muted">{k}</dt><dd className="mt-1 text-2xl font-semibold">{v}</dd></div>)}</dl></section>
 <div className="grid gap-5 lg:grid-cols-2"><form key={s.version} className="card space-y-4" action={configure}><h2 className="card-title">Toegang en pakket</h2>
 {Object.entries({pricing:current.version,project,tenant:s.tenant,version:s.version}).map(([name,value])=><input type="hidden" key={name} name={name} value={value}/>)}
 <label className="block">Pakket<select name="plan" className="mt-1 block w-full rounded-xl border border-line p-3" defaultValue={s.plan}>{BOOKING_PLAN_IDS.map(id=><option key={id} value={id}>{plans[id].name} · {plans[id].calendars} agenda’s</option>)}</select></label>
 <label className="block">Extra agenda’s<input name="extra" className="mt-1 block w-full rounded-xl border border-line p-3" type="number" min={0} max={20} required defaultValue={Math.max(0,s.calendars-active.calendars)}/></label>
 <label className="block"><input type="checkbox" name="reminders" defaultChecked={s.reminders&&!active.reminders}/> Herinneringen toevoegen indien niet inbegrepen</label>
 <label className="block"><input type="checkbox" name="accepting" defaultChecked={s.accepting}/> Online boeken openstellen</label>
 <p className="text-sm text-muted">Nu actief · Omzetinzage {s.income?"aan":"uit"} · Herinneringen {s.reminders?"aan":"uit"}</p>
 <button className="btn-primary">Instellingen toepassen</button></form>
 <section className="card"><h2 className="card-title">{current.individual?"Klantprijzen":"Standaardprijzen"}</h2>
 <p className="mb-4 text-sm text-muted">Eenmalig en per maand</p>
 {([...Object.values(plans),extras.calendar,extras.reminders]).map(p=><div className="flex flex-wrap justify-between gap-2 border-b border-line py-3 text-sm" key={p.name}><span>{p.name}</span><strong>{amount(p.setup)} · {amount(p.monthly)}</strong></div>)}
 <p className="mt-5 text-sm">Deze wijziging stuurt geen factuur en wijzigt geen abonnement.</p>
 <Link href={contact?"/pricing?klant="+contact:"/pricing"} className="btn-ghost mt-3">Pricing</Link> <Link href="/offertes" className="btn-ghost">Offertes</Link></section></div></div>
}