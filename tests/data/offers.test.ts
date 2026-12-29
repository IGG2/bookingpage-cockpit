import { describe, expect, test } from "vitest";
import { MemoryRepo } from "@/data/memory-repo";
import { getBookingQuotePage, saveBookingQuote } from "@/data/booking-quote";
import { currentBook, readCommerce, savePrices } from "@/data/commerce";
import { getOffers, recordOffer } from "@/data/offers";
import { NoteInput } from "@/data/schemas";
import { saveCustomerNote } from "@/data/customer-notes";
import { customerNotes } from "@/lib/customer-notes";
import { DEFAULT_BOOKING_QUOTE, priceBookingQuote } from "@/lib/booking-quotes";
import { quoteTotals } from "@/lib/offers";
import { DEFAULT_BOOK, PriceBook, readPrice } from "@/lib/pricing";

const day = "2026-12-29";
const delivery = { channel: "mail" as const, day };
const document = { reference: "Q-123", currency: "USD" as const, setup: 34500, monthly: 5500, url: null, text: "Voorbeeld" };

async function fixture() {
  const repo = new MemoryRepo();
  const client = await repo.insert("contacts", { name: "Studio Een" });
  const other = await repo.insert("contacts", { name: "Studio Twee" });
  const deal = await repo.insert("deals", { contact_id: client.id, stage: "offerte" });
  const second = await repo.insert("deals", { contact_id: other.id });
  return { repo, client, dealId: deal.id, second, other };
}

describe("Pricing", () => {
  test("controleert getallen, dubbelingen en inbegrepen extra’s", () => {
    expect(readPrice("1.250,25")).toBe(125025);
    expect(readPrice("99.95")).toBe(9995);
    for (const input of ["", "-10", "10,111", "12.00.45", "1e2"]) expect(readPrice(input)).toBeNaN();
    const book = structuredClone(DEFAULT_BOOK);
    book.plans.basis.reminders = true;
    book.options[0] = { ...book.options[0], onRequest: false, setup: 15000, monthly: 100 };
    const selection = { ...DEFAULT_BOOKING_QUOTE, custom: ["location", "domain"], reminders: true };
    expect(priceBookingQuote(selection, book)).toMatchObject({ setup: 265000, monthly: 45100, custom: ["Eigen domein"] });
    book.options[0].active = false;
    expect(() => priceBookingQuote(selection, book)).toThrow();
    book.options[0].name = book.plans.basis.name;
    expect(PriceBook.safeParse(book).success).toBe(false);
  });

  test("past tarieven per klant toe en bewaart de bedragen van oude concepten", async () => {
    const { repo, client, dealId, second } = await fixture();
    const draftId = crypto.randomUUID();
    await repo.saveNoteOnce({ id: draftId, contact_id: client.id, body:
      "Bookingpage.sr conceptofferte v1\n" + JSON.stringify({ dealId, selection: DEFAULT_BOOKING_QUOTE }) + "\n\nOorspronkelijke tekst" });
    const book = structuredClone(DEFAULT_BOOK);
    book.plans.basis.monthly = 79900;
    await savePrices(repo, { version: "/", contactId: null, book });
    await expect(savePrices(repo, { version: "/", contactId: null, book: DEFAULT_BOOK })).rejects.toThrow();
    const first = (await getBookingQuotePage(repo, dealId))!;
    expect(first.pricing.book.plans.basis.monthly).toBe(79900);
    await expect(saveBookingQuote(repo, { id: crypto.randomUUID(), dealId, selection: DEFAULT_BOOKING_QUOTE, version: "/" })).rejects.toThrow();
    const local = structuredClone(book);
    local.plans.basis.monthly = 65000;
    await savePrices(repo, { contactId: client.id, version: first.pricing.version, book: local });
    const own = (await getBookingQuotePage(repo, dealId))!.pricing;
    expect(own.book.plans.basis.monthly).toBe(65000);
    expect((await getBookingQuotePage(repo, second.id))!.pricing.book.plans.basis.monthly).toBe(79900);
    const saved = await saveBookingQuote(repo, { id: crypto.randomUUID(), dealId, version: own.version, selection: DEFAULT_BOOKING_QUOTE });
    await savePrices(repo, { contactId: client.id, version: own.version, book: null });
    expect(currentBook(readCommerce(await repo.list("notes")).prices, client.id).book.plans.basis.monthly).toBe(79900);
    await recordOffer(repo, { kind: "draft", dealId, draftId, delivery }, day);
    await recordOffer(repo, { kind: "draft", dealId, draftId: saved!.id, delivery }, day);
    const { rows } = await getOffers(repo, day);
    expect(rows.find(row => row.draftId === draftId)).toMatchObject({ monthly: 45000, text: "Oorspronkelijke tekst" });
    expect(rows.find(row => row.draftId === saved!.id)).toMatchObject({ monthly: 65000 });
    expect(customerNotes(await repo.list("notes"), client.id)).toHaveLength(0);
  });

  test("isoleert werkruimten en accepteert één gelijktijdige prijswijziging", async () => {
    const { repo, client, dealId } = await fixture();
    const changed = structuredClone(DEFAULT_BOOK);
    changed.plans.basis.setup = 12345;
    const saves = await Promise.allSettled([DEFAULT_BOOK, changed].map(book => savePrices(repo,
      { version: "/", contactId: client.id, book })));
    expect(saves.filter(row => row.status === "fulfilled")).toHaveLength(1);
    const note = (await repo.list("notes"))[0];
    expect(NoteInput.safeParse({ body: note.body }).success).toBe(false);
    expect((await saveCustomerNote(repo, { id: crypto.randomUUID(), dealId, body: note.body })).ok).toBe(false);
    await expect(savePrices(new MemoryRepo(), { version: "/", contactId: client.id, book: changed })).rejects.toThrow();
  });
});

describe("Verstuurde offertes", () => {
  test("een fase, een contactmoment en een concept zijn geen bewijs van verzending", async () => {
    const { repo, client, dealId, second } = await fixture();
    await repo.insert("touchpoints", { contact_id: client.id, direction: "uit", channel: "whatsapp", note: "Offerte besproken" });
    const draft = await saveBookingQuote(repo, { id: crypto.randomUUID(), dealId, selection: DEFAULT_BOOKING_QUOTE });
    const data = await getOffers(repo, day);
    expect(data.rows).toHaveLength(0);
    expect(data.drafts).toHaveLength(1);
    expect(data.review[0].channel).toBe("whatsapp");
    await expect(recordOffer(repo, { kind: "draft", draftId: draft!.id, dealId: second.id, delivery }, day)).rejects.toThrow();
    await expect(recordOffer(repo, { kind: "draft", draftId: draft!.id, dealId, delivery: { ...delivery, day: "2026-12-30" } }, day)).rejects.toThrow();
  });

  test("een persoonlijke prijsafspraak blijft bij de juiste versie, ook na nieuwe standaardprijzen", async () => {
    const { repo, client, dealId } = await fixture();
    await repo.update("contacts", client.id, { email: "test@example.com", phone: "+597 555 0123", whatsapp_ok: false });
    const agreedPrice = { setup: 175055, monthly: 35050 };
    const saved = await saveBookingQuote(repo, { id: crypto.randomUUID(), dealId,
      selection: { ...DEFAULT_BOOKING_QUOTE, agreedPrice } });
    const newer = structuredClone(DEFAULT_BOOK);
    newer.plans.basis.monthly = 99900;
    await savePrices(repo, { contactId: null, version: "/", book: newer });
    const send = { kind: "draft" as const, dealId, draftId: saved!.id, delivery };
    await recordOffer(repo, send, day);
    await recordOffer(repo, send, day);
    const register = await getOffers(repo, day);
    expect(register.rows).toHaveLength(1);
    expect(register.rows[0]).toMatchObject({ ...agreedPrice, currency: "SRD", status: "open" });
    expect(register.rows[0].text).toContain("SRD 350,50 per maand");
    expect(register.drafts).toHaveLength(0);
    expect(register.review).toHaveLength(0);
    const page = (await getBookingQuotePage(repo, dealId))!;
    expect(page.pricing.book.plans.basis.monthly).toBe(99900);
    expect(page.channels).toEqual({ email: "test@example.com", phone: null });
    expect(page.sentDrafts).toEqual([saved!.id]);
    expect(await repo.list("payments")).toHaveLength(0);
    expect(await repo.list("subscriptions")).toHaveLength(0);
  });

  test("houdt herverzending, afwijzing en ontvangst gescheiden, met historie per valuta", async () => {
    const { repo, client, dealId } = await fixture();
    const input = { kind: "external" as const, dealId, delivery, document };
    await Promise.all([recordOffer(repo, input, day), recordOffer(repo, input, day)]);
    await expect(recordOffer(repo, { ...input, document: { ...document, setup: 4 } }, day)).rejects.toThrow();
    const first = (await getOffers(repo, day)).rows;
    expect(first).toHaveLength(1);
    await recordOffer(repo, { kind: "resend", id: first[0].id, delivery: { channel: "whatsapp", day } }, day);
    const repeated = (await getOffers(repo, day)).rows;
    expect(repeated[0].deliveries).toHaveLength(2);
    expect(quoteTotals(repeated, "USD", "open")).toEqual({ count: 1, setup: 34500, monthly: 5500 });
    expect(quoteTotals(repeated, "SRD", "open").setup).toBe(0);
    await recordOffer(repo, { kind: "status", id: repeated[0].id, status: "afgewezen" }, day);
    await expect(recordOffer(repo, { kind: "status", id: repeated[0].id, status: "akkoord" }, day)).rejects.toThrow();
    await recordOffer(repo, { ...input, document: { ...document, reference: "Q-124" } }, day);
    const project = await repo.insert("projects", { name: "Studio", deal_id: dealId });
    for (const status of ["ontvangen", "verwacht"] as const) await repo.insert("payments",
      { project_id: project.id, amount_cents: 12000, currency: "USD", type: "aanbetaling", date: day, status });
    await repo.insert("payments", { deal_id: dealId, amount_cents: 3500, currency: "USD", type: "maandelijks", date: day, status: "ontvangen" });
    for (const status of ["actief", "gestopt"] as const) await repo.insert("subscriptions",
      { contact_id: client.id, amount_cents: 5500, currency: "USD", start_date: day, status });
    const result = await getOffers(repo, day);
    expect(result.rows).toHaveLength(2);
    expect(quoteTotals(result.rows, "USD", "open").setup).toBe(34500);
    expect(result.income.find(x => x.currency === "USD")).toMatchObject({ oneTime: 12000, recurring: 3500, mrr: 5500 });
  });
});
