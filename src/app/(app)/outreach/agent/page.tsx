import Link from "next/link";
import { AgentDraft, EnrollLead } from "@/components/outreach/AgentForms";
import { deliveryLabels, loadOutreachAgent } from "@/data/outreach-agent";
import { pauseOutreach, setAutomatic } from "@/data/outreach-agent-actions";

export const dynamic = "force-dynamic";

export default async function OutreachAgentPage() {
  const data = await loadOutreachAgent();
  const names = new Map(data.leads.map((d) => [d.contactId, d.name]));
  const enrolled = new Set(data.enrollments.map((e) => e.contact_id));
  const suggestions = data.leads.filter((d) => !enrolled.has(d.contactId) && d.due && d.due <= data.today);
  return (
    <div className="space-y-5">
      <header className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="large-title">AI-opvolgagent</h1>
        <Link href="/outreach" className="chip">Contactmomenten</Link>
      </header>
      <section className="card space-y-2">
        <h2 className="card-title">Automatische WhatsApp-opvolging</h2>
        <p className="text-sm text-muted">{data.ready ? (data.automatic ? "Automatische verzending staat aan." : "Automatische verzending staat gepauzeerd.") : "WhatsApp Business moet nog worden gekoppeld. Je kunt opvolgingen alvast inplannen."}</p>
        <p className="text-sm text-muted">Dagelijkse controle om 09.00 uur Surinaamse tijd. Maximaal één bericht voor een koude lead, twee voor een warme lead. Bij een reactie of afmelding stopt de opvolging.</p>
        {(data.ready || data.automatic) && <form action={setAutomatic}>
          <input type="hidden" name="enabled" value={data.automatic ? "no" : "yes"} />
          <button className="btn-primary">{data.automatic ? "Verzending pauzeren" : "Automatisch verzenden aanzetten"}</button>
        </form>}
      </section>
      <div className="grid gap-4 lg:grid-cols-2">
        <section className="card space-y-3">
          <h2 className="card-title">Opvolging inplannen</h2>
          <EnrollLead today={data.today} leads={data.leads.filter((d) => d.phone && !data.blocked.has(d.phone))} />
        </section>
        <section className="card space-y-2">
          <h2 className="card-title">Suggesties uit de Pipeline</h2>
          <p className="text-sm text-muted">{suggestions.filter((d) => d.warm).length} warm · {suggestions.filter((d) => !d.warm).length} koud</p>
          {suggestions.length ? <ul className="max-h-80 overflow-y-auto divide-y divide-line text-sm">
            {suggestions.map((d) => <li key={d.id} className="py-2">
              <Link href={`/pipeline?kaart=${d.id}`} className="font-medium text-accent">{d.name}</Link>
              <span className="text-muted"> · {d.warm ? "Warm" : "Koud"} · {d.due}</span>
              <p className="text-muted">{d.next ?? "Opvolging beoordelen"}{!d.phone && " · WhatsApp niet beschikbaar"}</p>
            </li>)}
          </ul> : <p className="text-sm text-muted">Geen openstaande opvolgdatums.</p>}
        </section>
      </div>
      <section className="card space-y-2">
        <h2 className="card-title">Geplande opvolgingen</h2>
        {data.enrollments.length === 0 ? <p className="text-sm text-muted">Nog geen leads ingepland.</p> : <ul className="divide-y divide-line text-sm">
          {data.enrollments.map((e) => {
            const lead = data.leads.find((d) => d.id === e.deal_id);
            const block = data.blocked.has(e.phone) ? "Afgemeld" : e.paused ? "Gepauzeerd" : !lead ? "Deal gesloten" :
              lead.phone !== e.phone ? "WhatsApp-nummer of kanaal gewijzigd" : data.stopped.has(e.contact_id) ? "Reactie ontvangen" : null;
            return <li key={e.contact_id} className="py-3">
              <div className="flex flex-wrap justify-between gap-2">
                <p><Link href={`/pipeline?kaart=${e.deal_id}`} className="font-medium text-accent">{names.get(e.contact_id) ?? "Gesloten deal"}</Link>
                  <span className="text-muted"> · {block ?? (lead?.warm ? "Warm" : "Koud")} · {e.starts_on}</span></p>
                {!block && <form action={pauseOutreach}><input type="hidden" name="contact" value={e.contact_id} /><button className="btn-ghost">Pauzeren</button></form>}
              </div>
              {!block && lead && <AgentDraft dealId={e.deal_id} phone={e.phone} initial={lead.warm
                ? "Goedendag, Bookingpage.sr hier. Zal ik u nog ergens mee helpen rond de demo? Als u geen berichten meer wilt, antwoord dan met STOP."
                : "Goedendag, Bookingpage.sr hier. Wilt u vrijblijvend een korte demo van een eigen online boekingspagina zien? Als u geen berichten meer wilt, antwoord dan met STOP."} />}
            </li>;
          })}
        </ul>}
      </section>
      <section className="card space-y-2">
        <h2 className="card-title">Verzendlog</h2>
        {data.deliveries.length === 0 ? <p className="text-sm text-muted">De agent heeft nog geen berichten verwerkt.</p> : <ul className="divide-y divide-line text-sm">
          {data.deliveries.map((m) => <li key={m.id} className="py-2">{names.get(m.contact_id) ?? "Contact"} · {deliveryLabels[m.status]}
            <span className="text-muted"> · {new Date(m.created_at).toLocaleString("nl-NL", { timeZone: "America/Paramaribo" })}</span></li>)}
        </ul>}
      </section>
    </div>
  );
}
