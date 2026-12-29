"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { BookingQuoteSelection } from "@/lib/booking-quotes";
import { getRepo } from "./index";
import { saveBookingQuote } from "./booking-quote";
import { PricingInput, savePrices } from "./commerce";
import { OfferChange, recordOffer } from "./offers";

const DraftInput = z.object({
  id: z.uuid(), dealId: z.uuid(), selection: BookingQuoteSelection, version: z.string().max(80).optional(),
}).strict();

function refreshQuotes() {
  revalidatePath("/offertes");
  revalidatePath("/pipeline/[dealId]/offerte", "page");
}

export async function saveBookingQuoteAction(input: unknown) {
  const parsed = DraftInput.safeParse(input);
  if (!parsed.success) return { error: "Controleer het pakket en de gegevens van de offerte." };
  try {
    const note = await saveBookingQuote(await getRepo(), parsed.data);
    if (!note) return { error: "Deze klantkaart is niet beschikbaar in deze werkruimte." };
    refreshQuotes();
    return { ok: true as const, id: note.id };
  } catch {
    return { error: "Opslaan mislukt. Vernieuw de pagina en controleer of de prijzen zijn gewijzigd." };
  }
}

export async function savePricingAction(input: unknown) {
  const parsed = PricingInput.safeParse(input);
  if (!parsed.success) return { error: "Gebruik unieke namen, geldige bedragen en hele aantallen agenda’s." };
  try {
    await savePrices(await getRepo(), parsed.data);
    revalidatePath("/pricing");
    refreshQuotes();
    return { ok: true as const };
  } catch {
    return { error: "Opslaan mislukt. Herlaad de prijslijst om de laatste wijzigingen te zien." };
  }
}

export async function recordOfferAction(input: unknown) {
  const parsed = OfferChange.safeParse(input);
  if (!parsed.success) return { error: "Controleer de offerte, het kanaal, de datum en de bedragen." };
  try {
    await recordOffer(await getRepo(), parsed.data);
    refreshQuotes();
    return { ok: true as const };
  } catch {
    return { error: parsed.data.kind === "external" ?
      "Controleer of het offertenummer al bestaat. Leg een extra verzending vast bij de bestaande offerte." :
      "Wijziging mislukt. Herlaad het overzicht en controleer de laatste versie." };
  }
}
