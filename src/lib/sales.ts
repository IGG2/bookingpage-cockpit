import { canPitchBooking } from "./booking-pitch";
import { localDay } from "./today";
import type { Contact, Deal, Touchpoint } from "./types";

export const SALES_OUTCOMES = ["interesse", "prijsvraag", "later", "geen_interesse"] as const;
export type SalesOutcome = (typeof SALES_OUTCOMES)[number];
export const SALES_OUTCOME_LABELS: Record<SalesOutcome, string> = {
  interesse: "Interesse",
  prijsvraag: "Vraag over prijs",
  later: "Later",
  geen_interesse: "Geen interesse",
};

export const OPEN_SALES_STAGES: ReadonlySet<Deal["stage"]> = new Set(["nieuw", "prospect", "benaderd", "gesprek", "demo", "offerte"]);
export const isWarmDeal = (stage: Deal["stage"]) => stage === "gesprek" || stage === "demo" || stage === "offerte";
export const isNewDeal = (stage: Deal["stage"]) => stage === "nieuw" || stage === "prospect";

export function inDailySalesWork(deal: Pick<Deal, "next_action" | "next_action_date"> & { contact_booking_system?: Contact["booking_system"] }) {
  return deal.contact_booking_system !== "heeft" || Boolean(deal.next_action?.trim() && deal.next_action_date);
}

const searchable = (value: string) => value.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLocaleLowerCase("nl");

export function matchesSalesSearch(query: string, fields: (string | null | undefined)[]) {
  const text = searchable(fields.filter(Boolean).join(" "));
  return searchable(query).trim().split(/\s+/).every((word) => text.includes(word));
}

export const COLD_STEPS = ["onderzoek", "toestemming", "klaar"] as const;
export type ColdStep = (typeof COLD_STEPS)[number];
export const COLD_LABELS: Record<ColdStep, string> = {
  onderzoek: "Te onderzoeken",
  toestemming: "Toestemming vragen",
  klaar: "Klaar voor pitch",
};

export type PitchEnrollment = {
  contact_id: string; deal_id: string; starts_on: string; enrolled_at: string; paused: boolean;
  phone: string; consent: string; consent_on?: string | null; purpose: "followup" | "booking_pitch";
};

export type PitchDelivery = {
  id: string; contact_id: string; deal_id: string; status: string; created_at: string; day: string;
  purpose: "followup" | "booking_pitch"; pitch_variant?: string | null;
};

export const PITCH_ACCEPTED = new Set(["accepted", "delivered", "read"]);
export const PITCH_DELIVERED = new Set(["delivered", "read"]);

export function coldLeadStep(deal: Deal, contact: Contact, touches: Pick<Touchpoint, "direction" | "at">[], enrollment: PitchEnrollment | undefined, blocked: boolean, checkedToday: string): ColdStep | null {
  if (!canPitchBooking(deal, contact, touches.some((touch) => touch.direction === "uit")) || blocked) return null;
  if (!contact.pitch?.trim() || !contact.source_url) return "onderzoek";
  const ready = contact.phone_e164 && contact.whatsapp_ok !== false && (!deal.outreach_channel || deal.outreach_channel === "whatsapp")
    && enrollment?.purpose === "booking_pitch" && enrollment.deal_id === deal.id && enrollment.phone === contact.phone_e164
    && enrollment.consent_on && enrollment.consent_on <= checkedToday && enrollment.consent?.trim() && !enrollment.paused
    && !touches.some((touch) => Date.parse(touch.at) >= Date.parse(enrollment.enrolled_at));
  return ready ? "klaar" : "toestemming";
}

type PitchFunnel = {
  branch: string; source: string; variant: string; delivered: number; positive: number; booked: number; won: number;
};

export function pitchFunnel(deliveries: PitchDelivery[], touches: Touchpoint[], deals: Deal[], contacts: Contact[]) {
  const throughDeal = new Map(deals.map((deal) => [deal.id, deal]));
  const throughContact = new Map(contacts.map((contact) => [contact.id, contact]));
  const inbound = new Map<string, Touchpoint[]>();
  for (const touch of touches) {
    if (touch.direction !== "in" || touch.channel !== "whatsapp") continue;
    const group = inbound.get(touch.contact_id) ?? [];
    group.push(touch);
    inbound.set(touch.contact_id, group);
  }

  const totals = { delivered: 0, positive: 0, booked: 0, won: 0 };
  const groups = new Map<string, PitchFunnel>();
  const seen = new Set<string>();
  const sorted = [...deliveries].sort((a, b) => a.created_at.localeCompare(b.created_at));
  for (const row of sorted) {
    if (row.purpose !== "booking_pitch" || !PITCH_DELIVERED.has(row.status) || seen.has(row.deal_id)) continue;
    const deal = throughDeal.get(row.deal_id);
    const contact = throughContact.get(row.contact_id);
    if (!deal || !contact || deal.contact_id !== contact.id) continue;
    seen.add(row.deal_id);
    const branch = contact.industry?.trim() || "Branche onbekend";
    const source = contact.source_channel ?? "Bron onbekend";
    const variant = row.pitch_variant ?? "Standaard";
    const key = JSON.stringify([branch, source, variant]);
    const group = groups.get(key) ?? { branch, source, variant, delivered: 0, positive: 0, booked: 0, won: 0 };
    const reply = (inbound.get(contact.id) ?? []).some((touch) => Date.parse(touch.at) >= Date.parse(row.created_at)
      && (touch.deal_id === null || touch.deal_id === deal.id)
      && (touch.sales_outcome === "interesse" || touch.sales_outcome === "prijsvraag"));
    const booked = Boolean(deal.demo_booked_on && deal.demo_booked_on >= row.day);
    const won = deal.stage === "gewonnen" && deal.won_at !== null && Date.parse(deal.won_at) >= Date.parse(row.created_at);
    for (const target of [group, totals]) {
      target.delivered++;
      target.positive += Number(reply);
      target.booked += Number(booked);
      target.won += Number(won);
    }
    groups.set(key, group);
  }
  return { totals, groups: [...groups.values()].sort((a, b) => b.delivered - a.delivered || a.branch.localeCompare(b.branch, "nl")) };
}

export function projectBlockages(projects: { id: string; stage: string; deadline: string | null }[], tasks: { project_id: string | null; status: string }[], now: Date) {
  const blocked = new Set(tasks.filter((task) => task.status === "geblokkeerd").map((task) => task.project_id));
  const today = localDay(now);
  return projects.filter((project) => project.stage !== "live" && project.stage !== "onderhoud"
    && (blocked.has(project.id) || (project.deadline !== null && project.deadline < today))).map((project) => project.id);
}
