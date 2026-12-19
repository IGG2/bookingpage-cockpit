import { SectionNav } from "@/components/ui/SectionNav";
import Link from "next/link";
import { bookingDemos, bookingPitch } from "@/lib/booking-demos";
import { OUTREACH_ACTIVATION_APPROVED, PITCH_DAILY_LIMIT, PITCH_MINIMUM } from "@/lib/booking-pitch";
import { AgentDraft, EnrollLead } from "@/components/outreach/AgentForms";
import { agentDaySummary, deliveryLabels, loadOutreachAgent } from "@/data/outreach-agent";
import { pauseOutreach, setAutomatic } from "@/data/outreach-agent-actions";

export const dynamic = "force-dynamic";

export default async function OutreachAgentPage({ searchParams }: { searchParams: Promise<{ lead?: string }> }) {
  const { lead: selectedLead } = await searchParams;
  const data = await loadOutreachAgent();
  const names = new Map(data.leads.map((d) => [d.contactId, d.name]));
  const enrolled = new Set(data.enrollments.map((e) => e.contact_id));
  const enrollable = data.leads.filter((d) => d.phone && !d.hold && !data.blocked.has(d.phone));
  const todayDeliveries = data.deliveries.filter((m) => m.day === data.today);
  const daily = agentDaySummary(data);
  const pitchedToday = daily.accepted;
  const pitchClaimsInProgress = todayDeliveries.filter((m) => m.purpose === "booking_pitch" && m.status === "processing").length;
  const remaining = Math.max(0, PITCH_DAILY_LIMIT - todayDeliveries.length);
  const shortfall = Math.max(0, PITCH_MINIMUM - pitchedToday - pitchClaimsInProgress - Math.min(remaining, data.pitchReady));
  const pitched = new Set(data.deliveries.filter((m) => m.purpose === "booking_pitch" && ["accepted","delivered","read"].includes(m.status)).map((m) => m.contact_id));
  const suggestions = data.leads.filter((d) => !enrolled.has(d.contactId) && !d.hold && !(d.phone&&data.blocked.has(d.phone)) && d.due && d.due <= data.today);
  return (
    <div className="space-y-5">
      <header className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="large-title">AI-opvolgagent</h1>
        <Link href="/outreach" className="chip">Contactmomenten</Link>
      </header>
      <SectionNav section="Verkoop" />
      <section className="card space-y-2">
        <h2 className="card-title">Automatische WhatsApp-opvolging</h2>
        <p className="text-sm text-muted">{data.ready ? (data.automatic ? "Automatische verzending staat aan." : "Automatische verzending staat gepauzeerd.") : "WhatsApp Business moet nog worden gekoppeld. Je kunt opvolgingen alvast inplannen."}</p>
        <p className="text-sm text-muted">De agent start dagelijks rond 09.00 uur Surinaamse tijd met {PITCH_MINIMUM} tot {PITCH_DAILY_LIMIT} eerste pitches voor een boekingssysteem. Elke pitch bevat twee voorbeelden. Daarna gebruikt de agent eventuele vrije plekken voor opvolging.</p>
        <p className="text-sm"><strong>{data.pitchReady} klaar</strong> voor een eerste pitch · <strong>{pitchedToday} vandaag</strong> door WhatsApp aangenomen · <strong>{daily.delivered} bezorgd</strong> · {daily.replies} WhatsApp-reacties</p>
        {shortfall > 0 && <p className="text-sm text-muted">{remaining < shortfall
          ? "De daglimiet laat geen ruimte meer om het dagdoel te halen."
          : `Voor de dagdoelstelling zijn ${shortfall} extra geschikte prospects met vastgelegde toestemming nodig.`}</p>}
        {!OUTREACH_ACTIVATION_APPROVED && <p className="text-xs text-muted">Activering is geblokkeerd tot de officiële koppeling, toestemming, afmelding en wachtrij in een geïsoleerde omgeving zijn gevalideerd.</p>}
        {((OUTREACH_ACTIVATION_APPROVED && data.ready) || data.automatic) && <form action={setAutomatic}>
          <input type="hidden" name="enabled" value={data.automatic ? "no" : "yes"} />
          <button className="btn-primary">{data.automatic ? "Verzending pauzeren" : "Automatisch verzenden aanzetten"}</button>
        </form>}
      </section>
      <div className="grid gap-4 lg:grid-cols-2">
        <section className="card space-y-3">
          <h2 className="card-title">Eerste boekingssysteempitch inplannen</h2>
          <p className="text-sm text-muted">De agent kiest per branche twee voorbeelden. Voor beauty zijn dat bijvoorbeeld {bookingDemos(null).map((demo, i) => <span key={demo.name}>{i > 0 && " en "}<a href={demo.url} target="_blank" rel="noopener noreferrer" className="text-accent">{demo.name}</a></span>)}.</p>
          <EnrollLead today={data.today} purpose="booking_pitch" selected={selectedLead} leads={enrollable.filter((d) => d.pitchCandidate && d.qualified)} />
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
          <details className="border-t border-line pt-2">
            <summary className="cursor-pointer text-sm text-accent">Opvolging inplannen</summary>
            <div className="pt-3">
              <EnrollLead today={data.today} purpose="followup" leads={enrollable} />
            </div>
          </details>
        </section>
      </div>
      <section className="card space-y-2">
        <h2 className="card-title">Geplande opvolgingen</h2>
        {data.enrollments.length === 0 ? <p className="text-sm text-muted">Nog geen leads ingepland.</p> : <ul className="divide-y divide-line text-sm">
          {data.enrollments.map((e) => {
            const lead = data.leads.find((d) => d.id === e.deal_id);
            const pitch = e.purpose === "booking_pitch";
            const block = data.blocked.has(e.phone) ? "Afgemeld" : e.paused ? "Gepauzeerd" : !lead ? "Deal gesloten" :
              lead.hold ? lead.hold : lead.phone !== e.phone ? "WhatsApp-nummer of kanaal gewijzigd" : data.stopped.has(e.contact_id) ? "Reactie ontvangen" :
              pitch && pitched.has(e.contact_id) ? "Pitch verstuurd" : pitch && !lead.pitchCandidate ? "Eerste pitch niet meer van toepassing" :
              pitch && !e.consent_on ? "Toestemmingsdatum ontbreekt" : pitch && !lead.qualified ? "Aanhaakpunt of bron ontbreekt" : null;
            return <li key={e.contact_id} className="py-3">
              <div className="flex flex-wrap justify-between gap-2">
                <p><Link href={`/pipeline?kaart=${e.deal_id}`} className="font-medium text-accent">{names.get(e.contact_id) ?? "Gesloten deal"}</Link>
                  <span className="text-muted"> · {block ?? (pitch ? "Eerste pitch" : lead?.warm ? "Warm" : "Koud")} · {e.starts_on}</span></p>
                {e.consent_on && <p className="text-xs text-muted">Toestemming {e.consent_on} · {e.consent}</p>}
                {!e.paused && <form action={pauseOutreach}><input type="hidden" name="contact" value={e.contact_id} /><button className="btn-ghost">Pauzeren</button></form>}
              </div>
              {!block && lead && <AgentDraft dealId={e.deal_id} phone={e.phone} ai={!pitch} initial={pitch ? bookingPitch(lead.name, lead.industry, lead.pitch) : lead.warm
                ? "Goedendag, Bookingpage.sr hier. Zal ik u nog ergens mee helpen rond de demo? Als u geen berichten meer wilt, antwoord dan met STOP."
                : "Goedendag, Bookingpage.sr hier. Wilt u vrijblijvend een korte demo van een eigen online boekingspagina zien? Als u geen berichten meer wilt, antwoord dan met STOP."} />}
            </li>;
          })}
        </ul>}
      </section>
      <section className="card space-y-2">
        <h2 className="card-title">Verzendlog</h2>
        {data.deliveries.length === 0 ? <p className="text-sm text-muted">De agent heeft nog geen berichten verwerkt.</p> : <ul className="divide-y divide-line text-sm">
          {data.deliveries.map((m) => <li key={m.id} className="py-2">{names.get(m.contact_id) ?? "Contact"} · {m.purpose === "booking_pitch" ? "Boekingssysteempitch" : "Opvolging"} · {deliveryLabels[m.status]}
            <span className="text-muted"> · {new Date(m.created_at).toLocaleString("nl-NL", { timeZone: "America/Paramaribo" })}</span></li>)}
        </ul>}
      </section>
    </div>
  );
}
