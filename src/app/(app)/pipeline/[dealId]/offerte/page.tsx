import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { BookingQuoteForm } from "@/components/pipeline/BookingQuoteForm";
import { getRepo } from "@/data";
import { getBookingQuotePage } from "@/data/booking-quote";
import { dealHref } from "@/lib/today";

export default async function BookingQuotePage({ params, searchParams }: { params: Promise<{ dealId: string }>; searchParams: Promise<{ concept?: string }> }) {
  const id = z.uuid().safeParse((await params).dealId);
  if (!id.success) notFound();
  const page = await getBookingQuotePage(await getRepo(), id.data);
  if (!page) notFound();

  return <div className="space-y-5">
    <header className="flex flex-wrap items-end justify-between gap-3">
      <div>
        <Link href={dealHref(id.data)} className="text-sm text-accent hover:underline">← Klantkaart</Link>
        <h1 className="large-title mt-2">Bookingpage-offerte</h1>
        <p className="mt-1 break-words text-muted">{page.customer}</p>
      </div>
    </header>
    <BookingQuoteForm dealId={id.data} {...page} draftId={(await searchParams).concept} />
  </div>;
}
