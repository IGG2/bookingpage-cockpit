import { z } from "zod";
import { readBookingQuoteNote } from "@/lib/booking-quotes";
import { isSystemNote } from "@/lib/customer-notes";
import { Delivery, ExternalOffer, OfferState, linkedIncome, type OfferClient, type SentOffer } from "@/lib/offers";
import { localDay } from "@/lib/today";
import { SERVICE_LABELS, STAGE_LABELS, type Contact, type Deal } from "@/lib/types";
import { readCommerce, saveRecord } from "./commerce";
import type { Repo } from "./repo";

const common = { dealId: z.uuid(), delivery: Delivery };
export const OfferChange = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("draft"), ...common, draftId: z.uuid() }).strict(),
  z.object({ kind: z.literal("external"), ...common, document: ExternalOffer }).strict(),
  z.object({ kind: z.literal("resend"), id: z.uuid(), delivery: Delivery }).strict(),
  z.object({ kind: z.literal("status"), id: z.uuid(), status: OfferState }).strict(),
]);
export type OfferChange = z.infer<typeof OfferChange>;

export async function recordOffer(repo: Repo, input: OfferChange, today = localDay(new Date())) {
  const data = OfferChange.parse(input);
  if ("delivery" in data && data.delivery.day > today) throw new Error("Ongeldige verzenddatum");
  const [contacts, deals, notes] = await Promise.all([repo.list("contacts"), repo.list("deals"), repo.list("notes")]);
  const { offers } = readCommerce(notes);
  const existing = "id" in data ? [...offers.values()].find(row => row.id === data.id) : undefined;
  const dealId = "dealId" in data ? data.dealId : existing?.offer.dealId;
  const deal = deals.find(row => row.id === dealId);
  const customer = contacts.find(row => row.id === deal?.contact_id);
  if (!deal || !customer) throw new Error("Onbekende klantkaart of verouderde wijziging");
  const contactId = customer.id;

  if (data.kind === "status" || data.kind === "resend") {
    if (!existing || existing.contactId !== contactId) throw new Error("Offerte niet gevonden");
    const original = existing.offer;
    if (data.kind === "resend" && original.deliveries.some(sent =>
      sent.channel === data.delivery.channel && sent.day === data.delivery.day)) return;
    const offer = data.kind === "status" ? { ...original, status: data.status }
      : { ...original, deliveries: [...original.deliveries, data.delivery].sort((a,b) => a.day.localeCompare(b.day)) };
    await saveRecord(repo, { kind: "offer", contactId, version: existing.version + 1, offer });
    return;
  }

  const base = { dealId: deal.id, status: "open" as const, deliveries: [data.delivery] };
  if (data.kind === "external") {
    const offer = { ...base, ...data.document, draftId: null, name: "Externe offerte" };
    await saveRecord(repo, { kind: "offer", contactId, version: 1, offer });
    return;
  }

  const note = notes.find(item => item.id === data.draftId && item.contact_id === contactId);
  const draft = note && readBookingQuoteNote(note.body);
  if (!draft || draft.dealId !== deal.id) throw new Error("Verkeerd concept");
  const offer = { ...base, ...draft.snapshot, draftId: data.draftId, text: draft.text, currency: "SRD" as const,
    reference: "BP-" + data.draftId.slice(0, 8).toUpperCase(), url: null };
  await saveRecord(repo, { kind: "offer", contactId, version: 1, offer });
}

function offerClients(deals: Deal[], contacts: Contact[]) {
  const byId = new Map(contacts.map(c => [c.id, c]));
  return deals.flatMap(deal => {
    const contact = byId.get(deal.contact_id);
    if (!contact) return [];
    const customer = contact.company || contact.name;
    const service = deal.service ? SERVICE_LABELS[deal.service] : "Overig";
    return [{ customer, contactId: contact.id, dealId: deal.id,
      description: `${customer} · ${service} · ${STAGE_LABELS[deal.stage]} · ${deal.id.slice(0, 6)}` }];
  }).sort((a,b) => a.customer.localeCompare(b.customer, "nl"));
}

export type ToCheck = OfferClient & {
  reason: string; url: string | null; channel?: Delivery["channel"]; date?: string;
};

export async function getOffers(repo: Repo, today: string) {
  const [contacts, deals, notes, touches, projects, payments, subs] = await Promise.all([
    repo.list("contacts"), repo.list("deals"), repo.list("notes"), repo.list("touchpoints"),
    repo.list("projects"), repo.list("payments"), repo.list("subscriptions"),
  ]);
  const { offers } = readCommerce(notes);
  const clients = offerClients(deals, contacts);
  const customers = new Map(clients.map(row => [row.dealId, row]));
  const rows: SentOffer[] = [];
  for (const { id, offer, contactId } of offers.values()) {
    const client = customers.get(offer.dealId);
    if (client && client.contactId === contactId) rows.push({ ...offer, id, customer: client.customer });
  }
  rows.sort((a,b) => b.deliveries.at(-1)!.day.localeCompare(a.deliveries.at(-1)!.day));
  const sent = new Set(rows.map(row => row.draftId));
  const drafts = notes.flatMap(note => {
    if (sent.has(note.id)) return [];
    const draft = readBookingQuoteNote(note.body);
    const client = draft && customers.get(draft.dealId);
    if (!draft || !client || client.contactId !== note.contact_id) return [];
    return [{ ...client, ...draft.snapshot, id: note.id, day: localDay(new Date(note.created_at)) }];
  }).sort((a,b) => b.day.localeCompare(a.day));

  // Dealfase of een losse link is geen verzendbewijs. Bied alleen een controle aan.
  const hints = /\b(?:offerte|prijsvoorstel|quotation)\b/i;
  const candidates = touches.filter(t => t.direction === "uit" && hints.test(t.note ?? ""))
    .sort((a,b) => b.at.localeCompare(a.at));
  const noteContacts = new Set(notes.filter(n => !isSystemNote(n.body) && hints.test(n.body)).map(n => n.contact_id));
  const review: ToCheck[] = [];
  for (const deal of deals) {
    const client = customers.get(deal.id);
    if (!client) continue;
    const previous = rows.filter(row => row.dealId === deal.id);
    const touch = candidates.find(t => t.contact_id === client.contactId && (!t.deal_id || t.deal_id === deal.id)
      && !previous.some(item => item.deliveries.some(sent => sent.day === localDay(new Date(t.at)) &&
        sent.channel === (t.channel === "whatsapp" || t.channel === "mail" ? t.channel : "anders"))));
    const url = deal.quote_url && /^https?:\/\//i.test(deal.quote_url) ? deal.quote_url : null;
    if (touch) {
      review.push({ ...client, reason: "Offerte genoemd in uitgaand contact", url,
        channel: touch.channel === "mail" || touch.channel === "whatsapp" ? touch.channel : "anders",
        date: localDay(new Date(touch.at)) });
    } else if (!previous.length && (url || deal.stage === "offerte" || noteContacts.has(deal.contact_id) || hints.test(deal.next_action ?? ""))) {
      review.push({ ...client, url, reason: url ? "Offertelink op de klantkaart" :
        deal.stage === "offerte" ? "Verkoopfase Offerte" : "Offerte genoemd op de klantkaart" });
    }
  }
  return { rows, clients, drafts, review, income: linkedIncome(rows, clients, projects, payments, subs, today) };
}

export type OfferData = Awaited<ReturnType<typeof getOffers>>;
