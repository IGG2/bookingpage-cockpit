import { describe, expect, it } from "vitest";
import { saveCustomerNote } from "@/data/customer-notes";
import { MemoryRepo } from "@/data/memory-repo";
import { bookingQuoteNote, DEFAULT_BOOKING_QUOTE } from "@/lib/booking-quotes";
import { CUSTOMER_NOTE_MAX_LENGTH, customerNotes } from "@/lib/customer-notes";

describe("klantnotities", () => {
  it("koppelt de notitie via de deal aan de klant en bewaart een herhaalde poging één keer", async () => {
    const repo = new MemoryRepo();
    const customer = await repo.insert("contacts", { name: "Voorbeeldsalon" });
    const firstDeal = await repo.insert("deals", { contact_id: customer.id });
    const secondDeal = await repo.insert("deals", { contact_id: customer.id });
    const input = { id: crypto.randomUUID(), dealId: firstDeal.id, body: "  Terugbellen na de lunch.\nVraag naar de planning.  " };

    const results = await Promise.all([saveCustomerNote(repo, input), saveCustomerNote(repo, input)]);
    expect(results).toEqual([{ ok: true }, { ok: true }]);
    const notes = await repo.list("notes");
    expect(notes).toHaveLength(1);
    expect(customerNotes(notes, secondDeal.contact_id)).toMatchObject([
      { contact_id: customer.id, body: "Terugbellen na de lunch.\nVraag naar de planning." },
    ]);
  });

  it("weigert ongeldige tekst, een ontbrekende deal en een contact buiten de werkruimte", async () => {
    const repo = new MemoryRepo();
    const customer = await repo.insert("contacts", { name: "Voorbeeldsalon" });
    const deal = await repo.insert("deals", { contact_id: customer.id });
    const invalidDeal = await repo.insert("deals", { contact_id: crypto.randomUUID() });
    const input = { id: crypto.randomUUID(), dealId: deal.id, body: "Geldige notitie" };

    expect((await saveCustomerNote(repo, { ...input, body: "   " })).ok).toBe(false);
    expect((await saveCustomerNote(repo, { ...input, body: "a".repeat(CUSTOMER_NOTE_MAX_LENGTH + 1) })).ok).toBe(false);
    expect((await saveCustomerNote(repo, { ...input, dealId: crypto.randomUUID() })).ok).toBe(false);
    expect((await saveCustomerNote(repo, { ...input, dealId: invalidDeal.id })).ok).toBe(false);
    const quote = bookingQuoteNote(deal.id, DEFAULT_BOOKING_QUOTE, "Fictieve offerte");
    expect((await saveCustomerNote(repo, { ...input, body: quote })).ok).toBe(false);
    expect(await repo.list("notes")).toEqual([]);
  });

  it("toont alleen notities van de klant, met de nieuwste bovenaan", async () => {
    const repo = new MemoryRepo();
    const customer = await repo.insert("contacts", { name: "Voorbeeldsalon" });
    const other = await repo.insert("contacts", { name: "Andere salon" });
    const older = await repo.insert("notes", { contact_id: customer.id, body: "Eerste notitie", created_at: "2026-12-26T12:00:00Z" });
    const newer = await repo.insert("notes", { contact_id: customer.id, body: "Nieuwste notitie", created_at: "2026-12-27T12:00:00Z" });
    await repo.insert("notes", { contact_id: other.id, body: "Notitie andere klant" });
    await repo.insert("notes", { contact_id: null, body: "Algemene notitie op Vandaag" });
    const quote = bookingQuoteNote(crypto.randomUUID(), DEFAULT_BOOKING_QUOTE, "Fictieve offerte");
    await repo.insert("notes", { contact_id: customer.id, body: quote });

    expect(customerNotes(await repo.list("notes"), customer.id)).toEqual([newer, older]);
  });
});
