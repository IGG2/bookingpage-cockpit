import { z } from "zod";
import { readBookingQuoteNote } from "@/lib/booking-quotes";
import { CUSTOMER_NOTE_MAX_LENGTH } from "@/lib/customer-notes";
import type { Repo } from "./repo";

const CustomerNoteInput = z.object({
  id: z.uuid(),
  dealId: z.uuid(),
  body: z.string().trim().min(1).max(CUSTOMER_NOTE_MAX_LENGTH).refine(body => !readBookingQuoteNote(body)),
});

export type CustomerNoteIn = z.input<typeof CustomerNoteInput>;

export async function saveCustomerNote(repo: Repo, input: CustomerNoteIn) {
  const parsed = CustomerNoteInput.safeParse(input);
  if (!parsed.success) return { ok: false, error: `Schrijf een notitie van 1 tot ${CUSTOMER_NOTE_MAX_LENGTH} tekens.` } as const;

  const { id, dealId, body } = parsed.data;
  const [deals, contacts] = await Promise.all([repo.list("deals"), repo.list("contacts")]);
  const deal = deals.find(row => row.id === dealId);
  const contact = contacts.find(row => row.id === deal?.contact_id);
  if (!contact) return { ok: false, error: "Deze klantkaart is niet beschikbaar in je werkruimte." } as const;

  await repo.saveNoteOnce({ id, contact_id: contact.id, body });
  return { ok: true } as const;
}
