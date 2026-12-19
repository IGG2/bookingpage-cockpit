import Link from "next/link";
import { AgentDraft } from "@/components/outreach/AgentForms";
import { QualificationForm } from "@/components/outreach/SalesForms";
import { SectionNav } from "@/components/ui/SectionNav";
import { getRepo } from "@/data";
import { loadOutreachAgent } from "@/data/outreach-agent";
import { getDashboardData } from "@/data/service";
import { bookingPitch } from "@/lib/booking-demos";
import { coldLeadStep, COLD_LABELS, COLD_STEPS, matchesSalesSearch, type ColdStep } from "@/lib/sales";
import { dealOutreachHold } from "@/lib/sales-command";
import { dealHref } from "@/lib/today";

export const dynamic = "force-dynamic";

export default async function ColdLeadsPage({ searchParams }: { searchParams: Promise<{ stap?: string; q?: string }> }) {
  const params = await searchParams;
  const step = COLD_STEPS.find((item) => item === params.stap) ?? "onderzoek";
  const query = typeof params.q === "string" ? params.q.trim().slice(0, 120) : "";
  const data = await getDashboardData(await getRepo());
  const agent = await loadOutreachAgent(data);
  const contacts = new Map(data.contacts.map((c) => [c.id, c]));
  const enrollments = new Map(agent.enrollments.map((e) => [e.contact_id, e]));
  const uncertain = new Set(agent.deliveries.filter((delivery) => delivery.purpose === "booking_pitch"
    && ["processing", "unknown", "failed"].includes(delivery.status)).map((delivery) => delivery.contact_id));
  const history = new Map<string, typeof data.touchpoints>();
  for (const touch of data.touchpoints) {
    const list = history.get(touch.contact_id) ?? [];
    list.push(touch);
    history.set(touch.contact_id, list);
  }
  const rows = data.deals.flatMap((deal) => {
    const contact = contacts.get(deal.contact_id);
    if (!contact || !matchesSalesSearch(query, [contact.name, contact.company, contact.industry, contact.location])) return [];
    const enrollment = enrollments.get(contact.id);
    const blocked = Boolean(dealOutreachHold(deal,history.get(contact.id)??[])) || contact.priority === "X" || uncertain.has(contact.id) || Boolean(contact.phone_e164 && agent.blocked.has(contact.phone_e164));
    const classification = coldLeadStep(deal, contact, history.get(contact.id) ?? [], enrollment, blocked, agent.today);
    return classification ? [{ deal, contact, enrollment, classification }] : [];
  }).sort((a, b) => (a.contact.priority ?? "Z").localeCompare(b.contact.priority ?? "Z") || a.contact.name.localeCompare(b.contact.name, "nl"));
  const href = (item: ColdStep) => {
    const p = new URLSearchParams({ stap: item });
    if (query) p.set("q", query);
    return `/verkoop/koude-leads?${p}`;
  };

  return (
    <div className="space-y-4">
      <h1 className="large-title">Koude leads</h1>
      <SectionNav section="Verkoop" />
      <div className="flex flex-wrap items-center justify-between gap-2">
        <nav className="segmented" aria-label="Stap koude leads">
          {COLD_STEPS.map((item) => <Link key={item} href={href(item)} className="segment" aria-current={step === item ? "page" : undefined}>
            {COLD_LABELS[item]} <span className="text-muted">{rows.filter((row) => row.classification === item).length}</span>
          </Link>)}
        </nav>
        <form action="/verkoop/koude-leads" role="search" className="flex min-w-0 items-center gap-2">
          <input type="hidden" name="stap" value={step} />
          <input aria-label="Zoek koude leads" name="q" type="search" maxLength={120} defaultValue={query} className="input min-w-0" />
          <button className="btn-ghost">Zoeken</button>
        </form>
      </div>
      <p className="text-sm text-muted">Leg een controleerbaar aanhaakpunt vast. Noteer WhatsApp-toestemming met datum en bron voordat een pitch klaarstaat.</p>
      <ul className="grid gap-3 md:grid-cols-2">
        {rows.filter((row) => row.classification === step).map(({ deal, contact, enrollment }) => (
          <li key={deal.id} className="card space-y-2 text-sm">
            <div className="flex flex-wrap items-center gap-2">
              <Link className="font-semibold text-accent" href={dealHref(deal.id)}>{contact.name}</Link>
              {contact.priority && <span className="pill">Prio {contact.priority}</span>}
              {contact.industry && <span className="text-muted">{contact.industry}</span>}
            </div>
            {contact.pitch && <p className="break-words">{contact.pitch}</p>}
            <QualificationForm contact={contact} />
            {step === "toestemming" && (contact.phone_e164 && contact.whatsapp_ok !== false && (!deal.outreach_channel || deal.outreach_channel === "whatsapp")
              ? <Link className="btn-ghost" href={`/outreach/agent?lead=${deal.id}`}>Toestemming vastleggen en inplannen</Link>
              : <p className="text-muted">WhatsApp is niet beschikbaar voor deze lead. Vraag via het gekozen kanaal om toestemming.</p>)}
            {step === "klaar" && enrollment && <>
              <p className="text-xs text-muted">Toestemming {enrollment.consent_on} · Start {enrollment.starts_on}</p>
              {contact.phone_e164 && <AgentDraft dealId={deal.id} initial={bookingPitch(contact.name, contact.industry, contact.pitch)} phone={contact.phone_e164} ai={false} />}
            </>}
          </li>
        ))}
      </ul>
      {!rows.some((row) => row.classification === step) && <p className="card text-sm text-muted">Geen leads in deze selectie.</p>}
    </div>
  );
}
