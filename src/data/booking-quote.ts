import { bookingQuoteNote, bookingQuoteText, readBookingQuoteNote, type BookingQuoteSelection } from "@/lib/booking-quotes";
import { dealOutreachHold } from "@/lib/sales-command";
import { localDay } from "@/lib/today";
import { currentBook, readCommerce } from "./commerce";
import type { Repo } from "./repo";

async function quoteCustomer(repo: Repo, dealId: string) {
  const [deals, contacts] = await Promise.all([repo.list("deals"), repo.list("contacts")]);
  const deal = deals.find(row => row.id === dealId);
  const customer = contacts.find(contact => contact.id === deal?.contact_id);
  return deal && customer ? { deal, customer } : null;
}

export async function getBookingQuotePage(repo: Repo, dealId: string) {
  const [match, notes, touches] = await Promise.all([quoteCustomer(repo, dealId), repo.list("notes"), repo.list("touchpoints")]);
  if (!match) return null;
  const { deal, customer } = match;
  const { prices, offers } = readCommerce(notes);
  const drafts = notes.filter(note => note.contact_id === customer.id).flatMap(note => {
    const draft = readBookingQuoteNote(note.body);
    return draft?.dealId === dealId ? [{ ...draft, id: note.id, createdAt: note.created_at }] : [];
  }).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const hold = dealOutreachHold(deal, touches) || deal.stage === "verloren";
  return {
    contactId: customer.id, customer: customer.company || customer.name, drafts,
    pricing: currentBook(prices, customer.id), today: localDay(new Date()),
    channels: { email: hold ? null : customer.email, phone: hold || customer.whatsapp_ok === false ? null : customer.phone_e164 },
    sentDrafts: [...offers.values()].filter(row => row.contactId === customer.id && row.offer.dealId === dealId)
      .flatMap(row => row.offer.draftId ? [row.offer.draftId] : []),
  };
}

export async function saveBookingQuote(repo: Repo, input: { id: string; dealId: string; selection: BookingQuoteSelection; version?: string }) {
  const [match, notes] = await Promise.all([quoteCustomer(repo, input.dealId), repo.list("notes")]);
  if (!match) return null;
  const { customer } = match;
  const pricing = currentBook(readCommerce(notes).prices, customer.id);
  if (pricing.version !== (input.version ?? "/")) throw new Error("De prijzen zijn gewijzigd");
  const text = bookingQuoteText(customer.company || customer.name, input.selection, pricing.book);
  return repo.saveNoteOnce({ id: input.id, contact_id: customer.id, body: bookingQuoteNote(input.dealId, input.selection, text, pricing.book) });
}
