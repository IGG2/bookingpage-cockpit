"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { BookingQuoteSelection } from "@/lib/booking-quotes";
import { getRepo } from "./index";
import { saveBookingQuote } from "./booking-quote";

const DraftInput = z.object({ id: z.uuid(), dealId: z.uuid(), selection: BookingQuoteSelection }).strict();

export async function saveBookingQuoteAction(input: unknown) {
  const parsed = DraftInput.safeParse(input);
  if (!parsed.success) return { error: "Controleer het pakket en de gegevens van de offerte." };
  try {
    const note = await saveBookingQuote(await getRepo(), parsed.data);
    if (!note) return { error: "Deze klantkaart is niet beschikbaar in deze werkruimte." };
    revalidatePath(`/pipeline/${parsed.data.dealId}/offerte`);
    return { ok: true as const };
  } catch {
    return { error: "Het concept kon niet worden opgeslagen. Probeer het opnieuw." };
  }
}
