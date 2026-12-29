import { OfferRegister } from "@/components/quotes/OfferRegister";
import { getRepo } from "@/data";
import { getOffers } from "@/data/offers";
import { localDay } from "@/lib/today";

export const dynamic = "force-dynamic";

export default async function OffersPage({ searchParams }: { searchParams: Promise<{ deal?: string }> }) {
  const today = localDay(new Date());
  const data = await getOffers(await getRepo(), today);
  const id = (await searchParams).deal;
  return <OfferRegister data={data} today={today} dealId={data.clients.find(row => row.dealId === id)?.dealId} />;
}
