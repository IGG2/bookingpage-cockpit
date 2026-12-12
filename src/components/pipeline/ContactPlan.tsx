"use client";
import { useId, useState, useTransition } from "react";
import { systemInfo } from "@/lib/system-prospects";
import { updateContactSegmentAction, updateDealAction } from "@/data/actions";
import { SEGMENT_APPROACH } from "@/lib/pitch";
import { BOOKING_SYSTEM_LABELS, BOOKING_SYSTEMS, type BookingSystem } from "@/lib/types";
import type { DashboardData } from "@/data/service";
import { LogTouchpoint } from "@/components/outreach/LogTouchpoint";
import { availableChannels, chosenChannel, instagramUrl, mailtoLink, PLAN_LABELS, suggestedMail, type PlanChannel } from "@/lib/contact-plan";
import { WhatsAppPanel } from "./WhatsAppPanel";

type D = DashboardData["deals"][number];

/** Alleen http(s)-links tonen; alles anders (javascript:, data:) wordt als platte tekst behandeld. */
const safeHref = (u: string | null) => (u && /^https?:\/\//i.test(u) ? u : null);

/**
 * Contactaanpak per prospect: bron, dienst en instructie zichtbaar; Imardio kiest het kanaal en bewaart
 * de instructie. Elke actie (WhatsApp/e-mail openen, bellen) vraagt een bewuste klik en registreert niets;
 * het contactmoment leg je daarna apart vast.
 */
export function ContactPlan({ deal }: { deal: D }) {
  const avail = availableChannels(deal);
  const current = chosenChannel(deal);
  const [editing, setEditing] = useState(false);
  const [pending, start] = useTransition();
  const source = safeHref(deal.contact_source_url);
  const site = safeHref(deal.contact_website);

  function save(fd: FormData) {
    const channel = String(fd.get("outreach_channel") ?? "") as PlanChannel;
    const note = String(fd.get("outreach_note") ?? "").trim();
    start(async () => {
      await updateDealAction(deal.id, { outreach_channel: channel, outreach_note: note || null });
      setEditing(false);
    });
  }

  return (
    <section className="space-y-2" data-testid="contactaanpak" aria-label={`Aanpak voor ${deal.contact_name}`}>
      {(source || site || deal.contact_location) && (
        <p className="text-xs text-muted flex flex-wrap gap-x-2">
          {source && <a href={source} target="_blank" rel="noopener noreferrer nofollow" className="text-accent hover:underline" data-testid="bron">Bron ↗</a>}
          {deal.contact_source_checked_on && <span>gecontroleerd {deal.contact_source_checked_on}</span>}
          {site && <a href={site} target="_blank" rel="noopener noreferrer nofollow" className="text-accent hover:underline">Website ↗</a>}
          {deal.contact_location && <span>📍 {deal.contact_location}</span>}
        </p>
      )}
      <div className="flex items-center justify-between gap-2 text-xs">
        <span>Kanaal: <strong data-testid="gekozen-kanaal">{PLAN_LABELS[current]}</strong>{!deal.outreach_channel && <span className="text-muted"> (voorstel)</span>}</span>
        <button type="button" className="text-accent hover:underline" onClick={() => setEditing((v) => !v)} aria-expanded={editing}>
          {editing ? "Annuleren" : "Aanpak wijzigen"}
        </button>
      </div>
      {deal.outreach_note && !editing && <p className="text-xs" data-testid="instructie">📝 {deal.outreach_note}</p>}
      <SegmentApproach deal={deal} />
      {editing && (
        <form action={save} className="space-y-2 border border-line rounded-lg p-2">
          <label className="block text-xs text-muted">Kanaal
            <select name="outreach_channel" defaultValue={current} className="input mt-1">
              {avail.map((c) => <option key={c} value={c}>{PLAN_LABELS[c]}</option>)}
            </select>
          </label>
          <label className="block text-xs text-muted">Instructie / vervolgactie
            <textarea name="outreach_note" maxLength={500} rows={2} defaultValue={deal.outreach_note ?? ""} className="input mt-1 text-sm" />
          </label>
          <button className="btn-primary w-full" disabled={pending}>Aanpak bewaren</button>
        </form>
      )}
      <ChannelAction deal={deal} channel={current} />
    </section>
  );
}

function ChannelAction({ deal, channel }: { deal: D; channel: PlanChannel }) {
  const who = [{ id: deal.contact_id, name: deal.contact_name }];
  switch (channel) {
    case "whatsapp":
      return <WhatsAppPanel deal={deal} />;
    case "mail":
      return deal.contact_email ? <MailPanel deal={deal} email={deal.contact_email} /> : null;
    case "telefoon":
      return deal.contact_phone_e164 ? (
        <div className="space-y-1">
          <a href={`tel:${deal.contact_phone_e164}`} className="btn-ghost block text-center">Bellen</a>
          <LogTouchpoint small label="Gebeld? Contactmoment vastleggen" defaultChannel="telefoon" contacts={who} />
        </div>
      ) : null;
    case "instagram":
      return deal.contact_instagram ? (
        <div className="space-y-1">
          <a href={instagramUrl(deal.contact_instagram)} target="_blank" rel="noopener noreferrer" className="btn-ghost block text-center">Instagram-profiel openen</a>
          <LogTouchpoint small label="Gestuurd? Contactmoment vastleggen" defaultChannel="instagram" contacts={who} />
        </div>
      ) : null;
    default:
      return <LogTouchpoint small label="Contactmoment vastleggen" defaultChannel="persoonlijk" contacts={who} />;
  }
}

function MailPanel({ deal, email }: { deal: D; email: string }) {
  const [open, setOpen] = useState(false);
  const init = suggestedMail(deal);
  const [subject, setSubject] = useState(init.subject);
  const [body, setBody] = useState(init.body);
  const id = useId();
  return (
    <div>
      <button type="button" className="btn-ghost w-full" aria-expanded={open} aria-controls={id} onClick={() => setOpen((v) => !v)}>
        E-mailconcept {open ? "sluiten" : "klaarzetten"}
      </button>
      {open && (
        <div id={id} className="mt-2 space-y-2" data-testid="mail-paneel">
          <p className="text-xs text-muted">Aan: {email}</p>
          <label className="block text-xs text-muted">Onderwerp
            <input value={subject} onChange={(e) => setSubject(e.target.value)} className="input mt-1 text-sm" />
          </label>
          <label className="block text-xs text-muted">E-mail aan {deal.contact_name}
            <textarea value={body} onChange={(e) => setBody(e.target.value)} rows={6} className="input mt-1 text-sm" />
          </label>
          <a href={mailtoLink(email, subject, body)} className="btn-primary block text-center">Open e-mailconcept</a>
          <p className="text-xs text-muted">Je mailprogramma opent met dit concept. Je verstuurt zelf; Cockpit legt niets automatisch vast.</p>
          <LogTouchpoint small label="Verstuurd? Contactmoment vastleggen" defaultChannel="mail" contacts={[{ id: deal.contact_id, name: deal.contact_name }]} />
        </div>
      )}
    </div>
  );
}

/** Segment (wel/geen boekingssysteem) kiezen en de bijbehorende pitch tonen. */
function SegmentApproach({ deal }: { deal: D }) {
  const [pending, start] = useTransition();
  const seg = deal.contact_booking_system ?? "onbekend";
  const a = SEGMENT_APPROACH[seg];
  const info = seg === "heeft" ? systemInfo(deal.contact_booking_system_name) : null;
  const setSeg = (v: string) => start(async () => {
    await updateContactSegmentAction(deal.contact_id, { booking_system: (v || null) as BookingSystem | null });
  });
  return (
    <details className="text-xs rounded-lg border border-line p-2" data-testid="segment-aanpak" open={seg === "heeft"}>
      <summary className="cursor-pointer">{a.title}</summary>
      <ul className="mt-1 list-disc pl-4 text-muted">{a.points.map((p) => <li key={p}>{p}</li>)}</ul>
      {seg === "heeft" && (deal.contact_booking_system_note || info) && (
        <div className="mt-2 space-y-1 rounded-md bg-fuchsia-50 p-2 text-fuchsia-950" data-testid="systeem-notitie">
          {deal.contact_booking_system_note && <p><strong>Notitie:</strong> {deal.contact_booking_system_note}</p>}
          {info && <p className="text-fuchsia-900/80"><strong>Over het systeem:</strong> {info}</p>}
        </div>
      )}
      <label className="mt-2 block text-muted">Boekingssysteem
        <select aria-label={`Boekingssysteem ${deal.contact_name}`} defaultValue={deal.contact_booking_system ?? ""} disabled={pending}
          onChange={(e) => setSeg(e.target.value)} className="input mt-1 py-1">
          <option value="">Onbekend</option>
          {BOOKING_SYSTEMS.map((b) => <option key={b} value={b}>{BOOKING_SYSTEM_LABELS[b]}</option>)}
        </select>
      </label>
    </details>
  );
}
