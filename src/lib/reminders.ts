import { differenceInCalendarDays, parseISO } from "date-fns";
import { availableChannels, mailtoLink } from "./contact-plan";
import { localDay, TZ } from "./today";
import { SERVICE_LABELS, type BookingSystem, type Channel, type DealStage, type ServiceType, type Touchpoint } from "./types";
import { whatsappLink } from "./whatsapp";

/**
 * Wacht op reactie en herinneringen.
 * Modus "handmatig" (besluit 2026-12-12): Cockpit zet de herinnering klaar en Imardio verstuurt met één klik.
 * Later automatisch versturen kan alleen via de officiële WhatsApp Business Cloud API (eigen account, goedgekeurde
 * templates, opt-in); dat wordt dan een tweede modus die dezelfde reminderState/reminderMessage gebruikt.
 */
export const REMINDER_MODE: "handmatig" | "whatsapp_cloud" = "handmatig";
export const REMINDER_AFTER_DAYS = 2;
const PITCH_REMINDER_AFTER_DAYS = 7;
const FIRST_PITCH_NOTE = "Eerste WhatsApp-pitch voor boekingssysteem met twee demo’s";
export const LATE_AFTER_DAYS = 3;
/** Na zoveel herinneringen zonder reactie: voorstel om te pauzeren of op Verloren te zetten. */
export const MAX_REMINDERS = 2;
/** Notitie waarmee een verstuurde herinnering als contactmoment wordt vastgelegd. */
export const REMINDER_NOTE = "Herinnering verstuurd";

export type WaitLevel = "wacht" | "herinnering" | "te_laat";
export type WaitState = { days: number; level: WaitLevel; since: string; channel: Channel; reminders: number; giveUp: boolean; reminderAfter?: number; onePitchReminder?: boolean };

const OPEN_WAIT_STAGES: DealStage[] = ["benaderd", "gesprek", "demo", "offerte"];

/**
 * Wacht deze deal op een reactie? Ja als het laatste contactmoment uitgaand is en er daarna niets binnenkwam.
 * Dagen tellen op de kalender van Paramaribo vanaf het laatste uitgaande bericht.
 */
export function reminderState(stage: DealStage, touches: Pick<Touchpoint, "direction" | "at" | "channel" | "note">[], now: Date, tz = TZ, reminderAfter = REMINDER_AFTER_DAYS): WaitState | null {
  if (!OPEN_WAIT_STAGES.includes(stage) || touches.length === 0) return null;
  const sorted = [...touches].sort((a, b) => Date.parse(a.at)-Date.parse(b.at) || Number(a.direction==="in")-Number(b.direction==="in"));
  const last = sorted[sorted.length - 1];
  if (last.direction !== "uit") return null;
  const lastIn = sorted.findLastIndex((t) => t.direction === "in");
  const outsSinceIn = sorted.slice(lastIn + 1).filter((t) => t.direction === "uit");
  const firstPitch = outsSinceIn.findIndex((touch) => touch.note === FIRST_PITCH_NOTE);
  const reminders = outsSinceIn.filter((t) => t.note?.startsWith(REMINDER_NOTE)).length;
  const days = Math.max(0, differenceInCalendarDays(parseISO(localDay(now, tz)), parseISO(localDay(new Date(last.at), tz))));
  if (firstPitch >= 0) {
    const followedUp = outsSinceIn.length > firstPitch + 1;
    return { days, level: days >= PITCH_REMINDER_AFTER_DAYS && !followedUp ? "herinnering" : "wacht",
      since: last.at, channel: last.channel, reminders, giveUp: followedUp, reminderAfter: PITCH_REMINDER_AFTER_DAYS, onePitchReminder: true };
  }
  const level: WaitLevel = days >= reminderAfter + (LATE_AFTER_DAYS - REMINDER_AFTER_DAYS) ? "te_laat" : days >= reminderAfter ? "herinnering" : "wacht";
  return { days, level, since: last.at, channel: last.channel, reminders, reminderAfter, giveUp: reminders >= MAX_REMINDERS && days >= reminderAfter };
}

export const reminderDue = (w: WaitState | null) => !!w && w.days >= (w.reminderAfter ?? REMINDER_AFTER_DAYS) && !w.giveUp;

/** Gebruik het eerdere contactkanaal en de actuele contactgegevens. */
export function reminderDraftLink(channel: Channel, contact: Parameters<typeof availableChannels>[0], text: string): string | null {
  if (channel === "whatsapp" && contact.contact_phone_e164 && availableChannels(contact).includes(channel)) {
    return whatsappLink(contact.contact_phone_e164, text);
  }
  if (channel === "mail" && contact.contact_email) {
    return mailtoLink(contact.contact_email, "Even terugkomen op mijn bericht", text);
  }
  return null;
}

/** Klaargezet herinneringsbericht, passend bij fase, dienst en segment. */
export function reminderMessage(d: { contact_name: string; stage: DealStage; service: ServiceType | null; booking_system?: BookingSystem | null }, nth = 1) {
  const name = d.contact_name.trim();
  const what = d.service ? `je eigen ${SERVICE_LABELS[d.service].toLowerCase()}` : "je eigen boekingspagina";
  if (d.stage === "demo") return `Hallo ${name}, heb je de demo van ${what} al kunnen bekijken? Ik pas hem graag aan op jouw zaak. Zal ik je even bellen?`;
  if (d.stage === "offerte") return `Hallo ${name}, heb je de offerte al kunnen bekijken? Als je vragen hebt over de prijs of de aanbetaling, hoor ik het graag.`;
  if (nth >= 2) return `Hallo ${name}, laatste berichtje van mij hierover: mocht ${what} later wél interessant zijn, dan sta ik voor je klaar. Succes met de zaak!`;
  if (d.booking_system === "heeft") return `Hallo ${name}, ik kom even terug op mijn bericht. Je gebruikt al een systeem; ik laat je graag zien hoe het met je eigen merk, betalen in SRD en minder no-shows kan. Interesse in een korte vergelijking?`;
  return `Hallo ${name}, ik kom even terug op mijn bericht over ${what}. Heb je er al naar kunnen kijken? Ik stuur je graag een voorbeeld van een salon die zo werkt.`;
}
