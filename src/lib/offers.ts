import { z } from "zod";
import { Label, Price } from "./pricing";
import { isActiveOn } from "./mrr";
import { CURRENCIES, type Currency, type Payment, type Project, type Subscription } from "./types";

export const CHANNEL_NAMES = { mail: "E-mail", whatsapp: "WhatsApp", anders: "Anders" } as const;
export const OFFER_STATES = { open: "In afwachting", akkoord: "Akkoord", afgewezen: "Afgewezen", vervangen: "Vervangen" } as const;
export const Delivery = z.object({
  channel: z.enum(["mail", "whatsapp", "anders"]),
  day: z.iso.date(),
}).strict();
export type Delivery = z.infer<typeof Delivery>;
export const OfferState = z.enum(["open", "akkoord", "afgewezen", "vervangen"]);
export type OfferState = z.infer<typeof OfferState>;

export const ExternalOffer = z.object({
  reference: Label,
  currency: z.enum(CURRENCIES),
  setup: Price,
  monthly: Price,
  url: z.string().trim().max(2000).pipe(z.url({ protocol: /^https?$/ })).nullable(),
  text: z.string().trim().max(6000),
}).strict();

export const ArchivedOffer = ExternalOffer.extend({
  dealId: z.uuid(),
  draftId: z.uuid().nullable(),
  name: Label,
  status: OfferState,
  deliveries: z.array(Delivery).min(1).max(100),
  text: z.string().max(20000),
});
export type SentOffer = z.infer<typeof ArchivedOffer> & { id: string; customer: string };
export type OfferClient = { dealId: string; contactId: string; customer: string; description: string };

export function quoteTotals(rows: SentOffer[], currency: Currency, status: OfferState) {
  const matching = rows.filter(row => row.currency === currency && row.status === status);
  return {
    count: matching.length,
    setup: matching.reduce((sum, item) => sum + item.setup, 0),
    monthly: matching.reduce((sum, item) => sum + item.monthly, 0),
  };
}

// Betalingen en contracten worden per bronregel geteld, ook bij herverzending of meerdere versies.
export function linkedIncome(offers: SentOffer[], clients: OfferClient[], projects: Project[],
  payments: Payment[], subscriptions: Subscription[], today: string) {
  const deals = new Set(offers.map(row => row.dealId));
  const contacts = new Set(clients.filter(row => deals.has(row.dealId)).map(row => row.contactId));
  const linkedProjects = new Set(projects.filter(row => row.deal_id && deals.has(row.deal_id)).map(row => row.id));
  const paid = payments.filter(row => row.status === "ontvangen" && row.date <= today &&
    (row.deal_id ? deals.has(row.deal_id) : row.project_id && linkedProjects.has(row.project_id)));
  const active = subscriptions.filter(row => isActiveOn(row, today) &&
    (row.project_id ? linkedProjects.has(row.project_id) : row.contact_id && contacts.has(row.contact_id)));
  return CURRENCIES.map(currency => {
    const received = paid.filter(row => row.currency === currency);
    return {
      currency,
      oneTime: received.reduce((sum, row) => row.type === "maandelijks" ? sum : sum + row.amount_cents, 0),
      recurring: received.reduce((sum, row) => row.type === "maandelijks" ? sum + row.amount_cents : sum, 0),
      mrr: active.reduce((sum, row) => row.currency === currency ? sum + row.amount_cents : sum, 0),
    };
  });
}
