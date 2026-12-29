import type { Note } from "./types";

export const CUSTOMER_NOTE_MAX_LENGTH = 2000;

export const commercePrefix = "Bookingpage.sr verkoopregister v1\n";
export function isSystemNote(body: string) {
  return body.startsWith(commercePrefix) || /^Bookingpage\.sr conceptofferte v\d+\n/.test(body);
}

export function customerNotes(notes: readonly Note[], contactId: string) {
  return notes
    .filter(note => note.contact_id === contactId && !isSystemNote(note.body))
    .sort((a, b) => b.created_at.localeCompare(a.created_at));
}
