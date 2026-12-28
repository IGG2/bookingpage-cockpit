import { readBookingQuoteNote } from "./booking-quotes";
import type { Note } from "./types";

export const CUSTOMER_NOTE_MAX_LENGTH = 2000;

export function customerNotes(notes: readonly Note[], contactId: string) {
  return notes
    .filter(note => note.contact_id === contactId && !readBookingQuoteNote(note.body))
    .sort((a, b) => b.created_at.localeCompare(a.created_at));
}
