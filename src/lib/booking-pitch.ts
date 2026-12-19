import type { Contact, Deal } from "./types";

export const PITCH_MINIMUM = 5;
export const PITCH_DAILY_LIMIT = 10;
// Release gate: enable only after official provider/consent/opt-out and durable queue validation in staging.
export const OUTREACH_ACTIVATION_APPROVED = false;
export type OutreachPurpose = "followup" | "booking_pitch";

export function canPitchBooking(deal: Pick<Deal, "stage" | "service">, contact: Pick<Contact, "booking_system"> | undefined, contacted: boolean) {
  return !!contact && contact.booking_system !== "heeft" && !contacted &&
    (deal.stage === "nieuw" || deal.stage === "prospect") && (deal.service === null || deal.service === "booking");
}
