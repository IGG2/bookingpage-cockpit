"use client";
import { useState } from "react";
import { dealTarget, LogTouchpoint } from "@/components/outreach/LogTouchpoint";
import type { DashboardData } from "@/data/service";
import { reminderReady } from "@/lib/sales-command";
import { REMINDER_NOTE, reminderDraftLink, reminderMessage } from "@/lib/reminders";
import { CHANNEL_LABELS, type DealStage } from "@/lib/types";

type D = DashboardData["deals"][number];

/**
 * Herinnering na 2+ dagen zonder reactie. Eén klik opent het klaargezette concept in het kanaal waarlangs is
 * benaderd; versturen doe je daar zelf. "Herinnering verstuurd" legt het daarna apart vast (en start de wachttijd opnieuw).
 */
export function ReminderPanel({ deal, today, onMove }: { deal: D; today: string; onMove: (id: string, s: DealStage) => void }) {
  const w = deal.wait;
  const [text, setText] = useState(() => reminderMessage({ ...deal, booking_system: deal.contact_booking_system }, (w?.reminders ?? 0) + 1));
  if (!w || (!reminderReady(deal,today) && !w.giveUp)) return null;
  // Openen van het concept legt niets vast en verstuurt niets; dat blijven twee bewuste acties van Imardio.

  if (w.giveUp && w.onePitchReminder) {
    return <p className="text-xs text-muted">De eenmalige pitchopvolging is gebruikt.</p>;
  }

  if (w.giveUp) {
    return (
      <div className="rounded-xl border border-red-300 bg-red-50 p-2 text-xs space-y-1" data-testid="herinnering-opgeven">
        <p><strong>{w.reminders} herinneringen</strong> zonder reactie. Op Verloren zetten of later opnieuw proberen?</p>
        <button type="button" className="btn-ghost w-full" onClick={() => onMove(deal.id, "verloren")}>Op Verloren zetten</button>
      </div>
    );
  }

  const channel = w.channel;
  const link = reminderDraftLink(channel, deal, text);

  return (
    <div className={`rounded-xl border p-2 text-xs space-y-1 ${w.level === "te_laat" ? "border-red-300 bg-red-50" : "border-orange-300 bg-orange-50"}`} data-testid="herinnering">
      <p className="font-medium">Herinnering klaar · {w.days} dagen geen reactie</p>
      <label className="block text-muted">Herinnering aan {deal.contact_name}
        <textarea value={text} onChange={(e) => setText(e.target.value)} rows={3} className="input mt-1 text-xs" />
      </label>
      {link
        ? <a href={link} target={channel === "whatsapp" ? "_blank" : undefined} rel="noopener noreferrer" className="btn-primary block text-center">Concept openen in {channel === "whatsapp" ? "WhatsApp" : "e-mail"}</a>
        : <p className="text-muted">Laatste contact via {CHANNEL_LABELS[channel]}. Gebruik de tekst hierboven voor je opvolging.</p>}
      {link && <p className="text-muted">Opent alleen het concept. Verstuur het bericht en leg het contactmoment daarna vast.</p>}
      <LogTouchpoint small label="Verstuurd? Herinnering vastleggen" defaultChannel={channel} targets={[dealTarget(deal)]}
        fixedNote={`${REMINDER_NOTE} (${w.reminders + 1})`} />
    </div>
  );
}
