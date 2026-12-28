import Link from "next/link";
import { notFound } from "next/navigation";
import type { ReactNode } from "react";
import { format, parseISO } from "date-fns";
import { nl } from "date-fns/locale";
import { formatInTimeZone } from "date-fns-tz";
import { z } from "zod";
import { AddCustomerAppointment, AppointmentStatus } from "@/components/customers/AppointmentControls";
import { getRepo } from "@/data";
import { loadCustomerDossier } from "@/data/customer-dossier";
import { BOOKING_PLANS } from "@/lib/booking-quotes";
import { externalCustomerUrl, sortCustomerAppointments } from "@/lib/customer-dossier";
import { formatMoney } from "@/lib/money";
import { SALES_OUTCOME_LABELS } from "@/lib/sales";
import { tasksHref } from "@/lib/tasks";
import { dealHref, localDay, TZ } from "@/lib/today";
import { CHANNEL_LABELS, PROJECT_STAGE_LABELS, SERVICE_LABELS, STAGE_LABELS, TASK_STATUS_LABELS } from "@/lib/types";

export const dynamic = "force-dynamic";

const dateText = (day: string) => format(parseISO(day), "d MMM yyyy", { locale: nl });
const momentText = (instant: string) => formatInTimeZone(instant, TZ, "d MMM yyyy · HH:mm", { locale: nl });
const paymentType = { aanbetaling: "Aanbetaling", eindbetaling: "Eindbetaling", maandelijks: "Maandbetaling" };

function Section({ id, title, empty, children, actions }: {
  id: string; title: string; empty?: string; children?: ReactNode; actions?: ReactNode;
}) {
  return <section id={id} aria-labelledby={`${id}-heading`} className="card min-w-0 scroll-mt-4 space-y-3">
    <h2 id={`${id}-heading`} className="text-lg font-semibold">{title}</h2>
    {actions}
    {empty ? <p className="text-sm text-muted">{empty}</p> : children}
  </section>;
}

const rowStyle = "space-y-1 py-2.5 first:pt-0 last:pb-0";
const linkStyle = "break-words font-medium text-accent hover:underline";

export default async function KlantdossierPage({ params }: { params: Promise<{ contactId: string }> }) {
  const { contactId } = await params;
  if (!z.uuid().safeParse(contactId).success) notFound();
  const dossier = await loadCustomerDossier(await getRepo(), contactId);
  if (!dossier) notFound();
  const { contact, deals, touchpoints, drafts, projects, tasks, payments, calendar } = dossier;
  const offerLinks = deals.flatMap(deal => {
    const href = externalCustomerUrl(deal.quote_url);
    return href ? [{ deal, href }] : [];
  });
  const today = localDay(new Date());
  const appointments = sortCustomerAppointments(calendar.appointments, today);
  const demos = deals.filter(deal => deal.demo_booked_on).sort((a, b) => b.demo_booked_on!.localeCompare(a.demo_booked_on!));
  const projectNames = new Map(projects.map(project => [project.id, project.name]));
  const sections = [
    ["gesprekken", "Gesprekken", touchpoints.length], ["offertes", "Offertes", drafts.length + offerLinks.length],
    ["projecten", "Projecten", projects.length], ["opdrachten", "Opdrachten", tasks.length],
    ["betalingen", "Betalingen", payments.length], ["afspraken", "Afspraken", appointments.length + demos.length],
  ] as const;
  const website = externalCustomerUrl(contact.website);
  const nextAction = deals.filter(deal => !["gewonnen", "verloren"].includes(deal.stage) && deal.next_action)
    .sort((a, b) => (a.next_action_date ?? "9999").localeCompare(b.next_action_date ?? "9999"))[0];
  const latest = touchpoints[0];

  return <div className="space-y-4">
    <Link href="/klanten" className={`text-sm ${linkStyle}`}>← Klanten</Link>
    <header className="card space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 space-y-1">
          <h1 className="large-title break-words">{contact.company || contact.name}</h1>
          <p className="break-words text-sm text-muted">
            {[contact.company && contact.company !== contact.name && contact.name, contact.industry, contact.location].filter(Boolean).join(" · ") || "Klantdossier"}
          </p>
        </div>
        {deals[0] && <Link href={dealHref(deals[0].id)} className="btn-ghost">Klantkaart in Pipeline</Link>}
      </div>
      {(contact.phone || contact.email || website) && <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm">
        {contact.phone && <span className="break-words">{contact.phone}</span>}
        {contact.email && <span className="break-all">{contact.email}</span>}
        {website && <a href={website} target="_blank" rel="noopener noreferrer" className={linkStyle}>Website ↗</a>}
      </div>}
      <dl className="grid gap-2 border-t border-line pt-3 sm:grid-cols-3">
        <div className="min-w-0">
          <dt className="text-xs text-muted">Verkoopfase</dt>
          <dd className="break-words text-sm font-medium">{deals[0] ? STAGE_LABELS[deals[0].stage] : "Geen deal"}</dd>
        </div>
        <div className="min-w-0">
          <dt className="text-xs text-muted">Laatste gesprek</dt>
          <dd className="break-words text-sm font-medium">{latest ? `${CHANNEL_LABELS[latest.channel]} · ${momentText(latest.at)}` : "Nog geen contactmoment"}</dd>
        </div>
        <div className="min-w-0">
          <dt className="text-xs text-muted">Volgende actie</dt>
          <dd className="break-words text-sm font-medium">{nextAction ? <Link href={dealHref(nextAction.id)} className={linkStyle}>
            {nextAction.next_action}{nextAction.next_action_date && ` · ${dateText(nextAction.next_action_date)}`}
          </Link> : "Geen actie vastgelegd"}</dd>
        </div>
      </dl>
    </header>

    <nav aria-label="Onderdelen klantdossier" className="flex flex-wrap gap-2">
      {sections.map(([id, label, count]) => <a key={id} href={`#${id}`} className="chip min-h-9 gap-2">
        {label}<span className="text-muted tabular-nums" aria-label={`${count} items`}>{count}</span>
      </a>)}
    </nav>

    <div className="grid items-start gap-4 lg:grid-cols-2">
      <Section id="gesprekken" title="Gesprekken" empty={touchpoints.length ? undefined : "Nog geen gesprekken vastgelegd."}>
        <ul className="divide-y divide-line">
          {touchpoints.map(touch => <li key={touch.id} className={rowStyle}>
            <p className="text-xs text-muted">
              {CHANNEL_LABELS[touch.channel]} · {touch.direction === "in" ? "Ontvangen" : "Verstuurd"} · <time dateTime={touch.at}>{momentText(touch.at)}</time>
              {touch.sales_outcome && ` · ${SALES_OUTCOME_LABELS[touch.sales_outcome]}`}
            </p>
            <p className="whitespace-pre-wrap break-words text-sm">{touch.note || "Contactmoment zonder notitie"}</p>
          </li>)}
        </ul>
      </Section>

      <Section id="offertes" title="Offertes" empty={drafts.length || offerLinks.length ? undefined : "Nog geen offertes opgeslagen of gekoppeld."}
        actions={deals[0] ? <Link href={`/pipeline/${deals[0].id}/offerte`} className="btn-ghost">Bookingpage-offerte openen</Link> : undefined}>
        <ul className="divide-y divide-line">
          {drafts.map(draft => <li key={draft.id} className={rowStyle}>
            <details>
              <summary className="break-words text-sm font-medium">Conceptofferte · {BOOKING_PLANS[draft.selection.plan].name}</summary>
              <p className="mt-2 whitespace-pre-wrap break-words rounded-lg bg-bg p-3 text-sm">{draft.text}</p>
            </details>
            <time dateTime={draft.createdAt} className="block text-xs text-muted">{dateText(localDay(new Date(draft.createdAt)))}</time>
          </li>)}
          {offerLinks.map(({ deal, href }) => <li key={deal.id} className={rowStyle}>
            <a href={href} target="_blank" rel="noopener noreferrer" className={`text-sm ${linkStyle}`}>Gekoppelde offerte{deal.service ? ` · ${SERVICE_LABELS[deal.service]}` : ""} ↗</a>
          </li>)}
        </ul>
      </Section>

      <Section id="projecten" title="Projecten" empty={projects.length ? undefined : "Nog geen projecten gekoppeld."}>
        <ul className="divide-y divide-line">
          {projects.map(project => <li key={project.id} className={rowStyle}>
            <Link href={`/projecten#project-${project.id}`} className={`text-sm ${linkStyle}`}>{project.name}</Link>
            <p className="text-xs text-muted">{PROJECT_STAGE_LABELS[project.stage]}{project.deadline && ` · Deadline ${dateText(project.deadline)}`}</p>
          </li>)}
        </ul>
      </Section>

      <Section id="opdrachten" title="Opdrachten" empty={tasks.length ? undefined : "Nog geen opdrachten in de gekoppelde projecten."}>
        <ul className="divide-y divide-line">
          {tasks.map(task => <li key={task.id} className={rowStyle}>
            <Link href={`${tasksHref({ project: task.project_id ?? undefined })}#taak-${task.id}`} className={`text-sm ${linkStyle}`}>{task.title}</Link>
            <p className="break-words text-xs text-muted">
              {projectNames.get(task.project_id ?? "")} · {TASK_STATUS_LABELS[task.status]}{task.due_date && ` · ${dateText(task.due_date)}`}
            </p>
            {task.next_step && <p className="whitespace-pre-wrap break-words text-sm">{task.next_step}</p>}
            {externalCustomerUrl(task.source_url) && <a href={externalCustomerUrl(task.source_url)!} className={`text-xs ${linkStyle}`} target="_blank" rel="noopener noreferrer">Bron openen ↗</a>}
          </li>)}
        </ul>
      </Section>

      <Section id="betalingen" title="Betalingen" empty={payments.length ? undefined : "Nog geen betalingen aan deze deals of projecten gekoppeld."}>
        <ul className="divide-y divide-line">
          {payments.map(payment => <li key={payment.id} className={`${rowStyle} flex flex-wrap justify-between gap-2`}>
            <div className="min-w-0">
              <p className="break-words text-sm font-medium">{paymentType[payment.type]}</p>
              <p className="break-words text-xs text-muted">{dateText(payment.date)} · {payment.status === "ontvangen" ? "Ontvangen" : "Verwacht"}
                {payment.project_id && ` · ${projectNames.get(payment.project_id)}`}
              </p>
            </div>
            <p className="shrink-0 text-sm font-semibold tabular-nums">{formatMoney({ cents: payment.amount_cents, currency: payment.currency })}</p>
          </li>)}
        </ul>
      </Section>

      <Section id="afspraken" title="Afspraken" empty={appointments.length || demos.length ? undefined : "Nog geen afspraken vastgelegd."}
        actions={calendar.available ? <AddCustomerAppointment contactId={contact.id} today={today} /> : <p className="text-sm text-muted">Nieuwe CRM-afspraken worden beschikbaar zodra de afsprakenopslag is geactiveerd.</p>}>
        <ul className="divide-y divide-line">
          {appointments.map(appointment => <li key={appointment.id} className={`${rowStyle} flex flex-wrap justify-between gap-2`}>
            <div className="min-w-0">
              <p className="break-words text-sm font-medium">{appointment.title}</p>
              <p className="text-xs text-muted">{dateText(appointment.scheduled_on)}{appointment.scheduled_time && ` · ${appointment.scheduled_time.slice(0, 5)} uur (Suriname)`}</p>
              {appointment.note && <p className="whitespace-pre-wrap break-words text-sm">{appointment.note}</p>}
            </div>
            <AppointmentStatus appointment={appointment} />
          </li>)}
          {demos.map(deal => <li key={deal.id} className={rowStyle}>
            <Link href={dealHref(deal.id)} className={`text-sm ${linkStyle}`}>Demo geboekt</Link>
            <p className="text-xs text-muted">Vastgelegd op {dateText(deal.demo_booked_on!)}</p>
          </li>)}
        </ul>
      </Section>
    </div>
  </div>;
}
