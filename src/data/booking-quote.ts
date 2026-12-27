import { bookingQuoteNote, bookingQuoteText, readBookingQuoteNote, type BookingQuoteSelection } from "@/lib/booking-quotes";
import type { Repo } from "./repo";

async function quoteCustomer(repo: Repo, dealId: string) {
  const [deals, contacts] = await Promise.all([repo.list("deals"), repo.list("contacts")]);
  const deal = deals.find(row => row.id === dealId);
  return deal ? contacts.find(contact => contact.id === deal.contact_id) : undefined;
}

export async function getBookingQuotePage(repo: Repo, dealId: string) {
  const customer = await quoteCustomer(repo, dealId);
  if (!customer) return null;

  const drafts = (await repo.list("notes")).filter(note => note.contact_id === customer.id).flatMap(note => {
    const draft = readBookingQuoteNote(note.body);
    return draft?.dealId === dealId ? [{ ...draft, id: note.id, createdAt: note.created_at }] : [];
  }).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  return { customer: customer.company || customer.name, drafts };
}

export async function saveBookingQuote(repo: Repo, input: { id: string; dealId: string; selection: BookingQuoteSelection }) {
  const customer = await quoteCustomer(repo, input.dealId);
  if (!customer) return null;
  const text = bookingQuoteText(customer.company || customer.name, input.selection);
  return repo.saveBookingQuoteNote({ id: input.id, contact_id: customer.id, body: bookingQuoteNote(input.dealId, input.selection, text) });
}
