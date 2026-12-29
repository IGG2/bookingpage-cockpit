import { notFound } from "next/navigation";
import { getRepo } from "@/data";
import { currentBook, readCommerce } from "@/data/commerce";
import { PricingEditor } from "@/components/quotes/PricingEditor";

export const dynamic = "force-dynamic";

export default async function PricingPage({ searchParams }: { searchParams: Promise<{ klant?: string }> }) {
  const contactId = (await searchParams).klant || null;
  const repo = await getRepo();
  const [contacts, notes, deals] = await Promise.all([repo.list("contacts"), repo.list("notes"), repo.list("deals")]);
  if (contactId && !contacts.some(c => c.id === contactId)) notFound();
  const { prices } = readCommerce(notes);
  const clients = contacts.map(c => ({
    id: c.id, name: c.company || c.name, own: Boolean(prices.get(c.id)?.book),
  })).sort((a,b) => a.name.localeCompare(b.name, "nl"));
  const clientDeals = contactId ? deals.filter(deal => deal.contact_id === contactId) : [];
  return <PricingEditor key={contactId ?? "shared"} contactId={contactId} clients={clients}
    current={currentBook(prices, contactId)} common={currentBook(prices, null).book}
    dealId={clientDeals.length === 1 ? clientDeals[0].id : null} />;
}
