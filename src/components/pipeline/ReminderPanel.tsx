"use client";
import { useState, useTransition } from "react";
import { logTouchpointAction } from "@/data/actions";
import type { DashboardData } from "@/data/service";
import { mailtoLink } from "@/lib/contact-plan";
import { REMINDER_NOTE, reminderDue, reminderMessage } from "@/lib/reminders";
import { whatsappLink } from "@/lib/whatsapp";
import type { Channel, DealStage } from "@/lib/types";

type D = DashboardData["deals"][number];

/**
 * Herinnering na 2+ dagen zonder reactie. Eén klik opent het klaargezette concept in het kanaal waarlangs is
 * benaderd; versturen doe je daar zelf. "Herinnering verstuurd" legt het daarna apart vast (en start de wachttijd opnieuw).
 */
export function ReminderPanel({ deal, onMove }: { deal: D; onMove: (id: string, s: DealStage) => void }) {
  const w = deal.wait;
  const [text, setText] = useState(() => reminderMessage({ ...deal, booking_system: deal.contact_booking_system }, (w?.reminders ?? 0) + 1));
  const [pending, start] = useTransition();
  if (!w || (!reminderDue(w) && !w.giveUp)) return null;
  // Openen van het concept legt niets vast en verstuurt niets; dat blijven twee bewuste acties van Imardio.

  if (w.giveUp) {
    return (
      <div className="rounded-xl border border-red-300 bg-red-50 p-2 text-xs space-y-1" data-testid="herinnering-opgeven">
        <p><strong>{w.reminders} herinneringen</strong> zonder reactie. Op Verloren zetten of later opnieuw proberen?</p>
        <button type="button" className="btn-ghost w-full" onClick={() => onMove(deal.id, "verloren")}>Op Verloren zetten</button>
      </div>
    );
  }

  const channel: Channel = deal.contact_phone_e164 && (w.channel === "whatsapp" || !deal.contact_email) ? "whatsapp" : deal.contact_email ? "mail" : w.channel;
  const link = channel === "whatsapp" && deal.contact_phone_e164 ? whatsappLink(deal.contact_phone_e164, text)
    : channel === "mail" && deal.contact_email ? mailtoLink(deal.contact_email, "Even terugkomen op mijn bericht", text) : null;
  const sent = () => start(async () => {
    await logTouchpointAction({ contactId: deal.contact_id, channel, direction: "uit", note: `${REMINDER_NOTE} (${w.reminders + 1})`, replied: false });
  });

  return (
    <div className={`rounded-xl border p-2 text-xs space-y-1 ${w.level === "te_laat" ? "border-red-300 bg-red-50" : "border-orange-300 bg-orange-50"}`} data-testid="herinnering">
      <p className="font-medium">Herinnering klaar · {w.days} dagen geen reactie</p>
      <label className="block text-muted">Herinnering aan {deal.contact_name}
        <textarea value={text} onChange={(e) => setText(e.target.value)} rows={3} className="input mt-1 text-xs" />
      </label>
      {link
        ? <a href={link} target={channel === "whatsapp" ? "_blank" : undefined} rel="noopener noreferrer" className="btn-primary block text-center">Concept openen in {channel === "whatsapp" ? "WhatsApp" : "e-mail"}</a>
        : <p className="text-muted">Geen nummer of e-mail bekend: stuur de herinnering via {w.channel}.</p>}
      <p className="text-muted">Opent alleen het concept. Je verstuurt zelf; leg het daarna hieronder vast.</p>
      <button type="button" className="btn-ghost w-full" disabled={pending} onClick={sent}>Verstuurd? Herinnering vastleggen</button>
    </div>
  );
}
