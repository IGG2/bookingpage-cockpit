import { describe, expect, it } from "vitest";
import { getBookingQuotePage, saveBookingQuote } from "@/data/booking-quote";
import { MemoryRepo } from "@/data/memory-repo";
import { BookingQuoteSelection, DEFAULT_BOOKING_QUOTE, priceBookingQuote, readBookingQuoteNote } from "@/lib/booking-quotes";

describe("Bookingpage-conceptoffertes", () => {
  it("rekent de catalogus en extra's afzonderlijk in centen en rekent geen inbegrepen WhatsApp dubbel", () => {
    expect(priceBookingQuote({ ...DEFAULT_BOOKING_QUOTE, extraCalendars: 1 })).toMatchObject({ setup: 300_000, monthly: 62_500, calendars: 2, income: false });
    expect(priceBookingQuote({ ...DEFAULT_BOOKING_QUOTE, plan: "business", reminders: true, custom: ["domain"] })).toMatchObject({ setup: 450_000, monthly: 95_000, reminders: true, custom: ["Eigen domein"] });
    expect(priceBookingQuote({ ...DEFAULT_BOOKING_QUOTE, plan: "team", extraCalendars: 2 })).toMatchObject({ setup: 750_000, monthly: 135_000, calendars: 5 });
    expect(priceBookingQuote({ ...DEFAULT_BOOKING_QUOTE, plan: "team_plus", reminders: true })).toMatchObject({ setup: 750_000, monthly: 145_000, calendars: 5 });
  });

  it("weigert ongeldige aantallen, opties en door de client gestuurde prijsvelden", () => {
    expect(BookingQuoteSelection.safeParse({ ...DEFAULT_BOOKING_QUOTE, extraCalendars: -1 }).success).toBe(false);
    expect(BookingQuoteSelection.safeParse({ ...DEFAULT_BOOKING_QUOTE, custom: ["unknown"] }).success).toBe(false);
    expect(BookingQuoteSelection.safeParse({ ...DEFAULT_BOOKING_QUOTE, monthly: 1 }).success).toBe(false);
    expect(readBookingQuoteNote("Bookingpage.sr conceptofferte v1\n{\n\nAndere notitie")).toBeNull();
  });

  it("bewaart de prijsversie bij de juiste deal zonder de pipeline of indiening te verdubbelen", async () => {
    const repo = new MemoryRepo();
    const contact = await repo.insert("contacts", { name: "Voorbeeldstudio" });
    const deal = await repo.insert("deals", { contact_id: contact.id, stage: "nieuw", value_cents: 0 });
    const otherDeal = await repo.insert("deals", { contact_id: contact.id, stage: "benaderd" });
    const input = { id: crypto.randomUUID(), dealId: deal.id, selection: DEFAULT_BOOKING_QUOTE };
    const first = await saveBookingQuote(repo, input);
    const repeated = await saveBookingQuote(repo, input);
    expect(first).toEqual(repeated);
    expect((await repo.list("notes"))).toHaveLength(1);
    expect((await getBookingQuotePage(repo, deal.id))?.drafts[0].text).toContain("SRD 450,00 per maand");
    expect((await getBookingQuotePage(repo, otherDeal.id))?.drafts).toEqual([]);
    expect(await saveBookingQuote(new MemoryRepo(), input)).toBeNull();
    expect(await repo.list("deals")).toContainEqual(expect.objectContaining({ id: deal.id, stage: "nieuw", value_cents: 0 }));
  });
});
