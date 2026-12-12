import { SERVICE_LABELS, type DealStage, type ServiceType } from "./types";

/** wa.me-link: WhatsApp opent met het bericht klaar; de gebruiker drukt zelf op Verzenden. */
export function whatsappLink(phoneE164: string, text: string) {
  const digits = phoneE164.replace(/\D/g, "");
  const q = text.trim() ? `?text=${encodeURIComponent(text.trim())}` : "";
  return `https://wa.me/${digits}${q}`;
}

const offer = (s: ServiceType | null) =>
  s === "webshop" ? "een eigen webshop" : s === "website" ? "een eigen website" : s === "bestel" ? "een eigen bestelpagina"
    : s === "reservering" ? "een eigen reserveringspagina" : "een eigen online boekingspagina";

/** Passend klaargezet bericht: eerste bericht of opvolging, afhankelijk van de fase. */
export function suggestedMessage(d: { contact_name: string; stage: DealStage; service: ServiceType | null; contact_booking_system?: "geen" | "heeft" | null }) {
  const name = d.contact_name.trim();
  if ((d.stage === "nieuw" || d.stage === "prospect") && d.contact_booking_system === "heeft") {
    return `Hallo ${name}! Met Bookingpage.sr. Ik zie dat je al online afspraken aanneemt, mooi! Wij bouwen ${offer(d.service)} onder je eigen naam, met betalen en aanbetalen in SRD en herinneringen tegen no-shows, zonder commissie per boeking. Mag ik je vrijblijvend laten zien hoe dat naast of in plaats van je huidige systeem werkt?`;
  }
  if (d.stage === "nieuw" || d.stage === "prospect") {
    return `Hallo ${name}! Met Bookingpage.sr. Wij maken ${offer(d.service)}, zodat je klanten zelf 24/7 kunnen ${d.service === "webshop" || d.service === "bestel" ? "bestellen" : "boeken"} via één link in je bio of WhatsApp. Mag ik je vrijblijvend een korte demo sturen?`;
  }
  const what = d.service ? `je eigen ${SERVICE_LABELS[d.service]}` : "je eigen boekingspagina";
  return `Hallo ${name}, ik kom even terug op mijn bericht over ${what}. Heb je er al naar kunnen kijken? Ik denk graag met je mee.`;
}
