import { createHash } from "node:crypto";
import { z } from "zod";
import { commercePrefix } from "@/lib/customer-notes";
import { ArchivedOffer } from "@/lib/offers";
import { DEFAULT_BOOK, PriceBook, type CurrentBook } from "@/lib/pricing";
import type { Note } from "@/lib/types";
import type { Repo } from "./repo";

const Version = z.number().int().positive();
const RecordBody = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("pricing"), contactId: z.uuid().nullable(), version: Version, book: PriceBook.nullable() }),
  z.object({ kind: z.literal("offer"), contactId: z.uuid(), version: Version, offer: ArchivedOffer }),
]);
type RecordBody = z.infer<typeof RecordBody>;

export function readCommerce(notes: Note[]) {
  const prices = new Map<string | null, { id: string; version: number; book: PriceBook | null }>();
  const offers = new Map<string, { id: string; version: number; contactId: string; offer: z.infer<typeof ArchivedOffer> }>();
  for (const note of notes) {
    if (!note.body.startsWith(commercePrefix)) continue;
    let record: RecordBody;
    try {
      record = RecordBody.parse(JSON.parse(note.body.slice(commercePrefix.length)));
    } catch {
      throw new Error("Het verkoopregister bevat een onleesbare versie.");
    }
    if (note.contact_id !== record.contactId) continue;
    if (record.kind === "pricing") {
      if ((prices.get(record.contactId)?.version ?? 0) < record.version) prices.set(record.contactId, { ...record, id: note.id });
    } else {
      const key = offerKey(record.offer);
      if ((offers.get(key)?.version ?? 0) < record.version) offers.set(key, { ...record, id: note.id });
    }
  }
  return { prices, offers };
}

export function offerKey(offer: Pick<z.infer<typeof ArchivedOffer>, "dealId" | "draftId" | "reference">) {
  const ref = offer.draftId ?? "extern:" + offer.reference.trim().toLowerCase().replace(/\s+/g, " ");
  return `${offer.dealId}:${ref}`;
}

// Per werkruimte en opeenvolgende versie is er één schrijfplek. Een herhaling is veilig,
// twee verschillende wijzigingen op dezelfde versie kunnen elkaar niet overschrijven.
export async function saveRecord(repo: Repo, input: RecordBody) {
  const value = RecordBody.parse(input);
  const key = value.kind === "pricing" ? value.contactId : offerKey(value.offer);
  const hash = createHash("sha256").update(JSON.stringify([repo.workspaceId, value.kind, key, value.version])).digest("hex");
  const id = `${hash.slice(0,8)}-${hash.slice(8,12)}-4${hash.slice(13,16)}-a${hash.slice(17,20)}-${hash.slice(20,32)}`;
  return repo.saveNoteOnce({ id, contact_id: value.contactId, body: commercePrefix + JSON.stringify(value) });
}

type Prices = ReturnType<typeof readCommerce>["prices"];
export function currentBook(prices: Prices, contactId: string | null): CurrentBook {
  const shared = prices.get(null);
  const customer = contactId ? prices.get(contactId) : undefined;
  return {
    book: customer?.book ?? shared?.book ?? DEFAULT_BOOK,
    individual: Boolean(customer?.book),
    version: customer?.book ? customer.id : [shared?.id, customer?.id].join("/"),
  };
}

export const PricingInput = z.object({
  contactId: z.uuid().nullable(),
  version: z.string().max(80),
  book: PriceBook.nullable(),
}).strict().refine(value => value.contactId || value.book);

export async function savePrices(repo: Repo, input: z.infer<typeof PricingInput>) {
  const { contactId, version, book } = PricingInput.parse(input);
  const [notes, contacts] = await Promise.all([repo.list("notes"), repo.list("contacts")]);
  if (contactId && !contacts.some(contact => contact.id === contactId)) throw new Error("Klant niet gevonden");
  const { prices } = readCommerce(notes);
  if (currentBook(prices, contactId).version !== version) {
    if (JSON.stringify(prices.get(contactId)?.book) === JSON.stringify(book)) return;
    throw new Error("De prijslijst is gewijzigd.");
  }
  await saveRecord(repo, { kind: "pricing", contactId, book, version: (prices.get(contactId)?.version ?? 0) + 1 });
}
