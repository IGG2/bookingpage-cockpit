import { SERVICE_LABELS, type Channel, type DealStage, type ServiceType } from "./types";

/** Kanalen waarmee Imardio een prospect kan benaderen; "persoonlijk" = eigen instructie. */
export const PLAN_CHANNELS = ["whatsapp", "mail", "telefoon", "instagram", "persoonlijk"] as const;
export type PlanChannel = (typeof PLAN_CHANNELS)[number];
export const PLAN_LABELS: Record<PlanChannel, string> = {
  whatsapp: "WhatsApp", mail: "E-mail", telefoon: "Bellen", instagram: "Instagram", persoonlijk: "Eigen instructie",
};

type C = { contact_phone_e164: string | null; contact_whatsapp_ok: boolean | null; contact_email: string | null; contact_instagram: string | null };

/** Alleen kanalen die de prospect publiek toont. WhatsApp alleen als het nummer niet expliciet geen WhatsApp is. */
export function availableChannels(c: C): PlanChannel[] {
  const out: PlanChannel[] = [];
  if (c.contact_phone_e164 && c.contact_whatsapp_ok !== false) out.push("whatsapp");
  if (c.contact_email) out.push("mail");
  if (c.contact_phone_e164) out.push("telefoon");
  if (c.contact_instagram) out.push("instagram");
  out.push("persoonlijk");
  return out;
}

/** Opgeslagen keuze als die (nog) kan, anders het eerste beschikbare kanaal. */
export function chosenChannel(c: C & { outreach_channel: Channel | null }): PlanChannel {
  const avail = availableChannels(c);
  const saved = c.outreach_channel as PlanChannel | null;
  return saved && avail.includes(saved) ? saved : avail[0];
}

export const mailtoLink = (email: string, subject: string, body: string) =>
  `mailto:${encodeURIComponent(email.trim())}?subject=${encodeURIComponent(subject.trim())}&body=${encodeURIComponent(body.trim())}`;

export const instagramUrl = (handle: string) => `https://www.instagram.com/${encodeURIComponent(handle.replace(/^@+/, ""))}/`;

export function suggestedMail(d: { contact_name: string; stage: DealStage; service: ServiceType | null }) {
  const what = d.service ? SERVICE_LABELS[d.service] : "Bookingpage";
  const subject = `${what} voor ${d.contact_name.trim()}`;
  const body = d.stage === "nieuw" || d.stage === "prospect"
    ? `Goedendag,\n\nIk ben van Bookingpage.sr. Wij maken een eigen ${what.toLowerCase()} voor zaken zoals ${d.contact_name.trim()}, zodat klanten zelf online kunnen boeken of bestellen via één link.\n\nMag ik u vrijblijvend een korte demo sturen?\n\nMet vriendelijke groet,\nBookingpage.sr`
    : `Goedendag,\n\nIk kom graag even terug op mijn eerdere bericht over een eigen ${what.toLowerCase()}. Heeft u er al naar kunnen kijken?\n\nMet vriendelijke groet,\nBookingpage.sr`;
  return { subject, body };
}
