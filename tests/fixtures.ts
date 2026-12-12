import type { Contact, Deal, Payment, Project, Subscription, Touchpoint } from "@/lib/types";

let n = 0;
const id = () => `id-${++n}`;

export const deal = (p: Partial<Deal> = {}): Deal => ({
  id: id(), contact_id: "c1", service: "booking", value_cents: 0, currency: "SRD", stage: "gesprek",
  probability: 50, next_action: "Bellen", next_action_date: null, expected_close: null,
  created_at: "2026-11-01T12:00:00Z", won_at: null, outreach_channel: null, outreach_note: null,
  stage_changed_at: p.created_at ?? "2026-11-01T12:00:00Z", stage_since_estimated: false, ...p,
});
export const contact = (p: Partial<Contact> = {}): Contact => ({
  id: id(), name: "Salon Fictief", company: null, industry: null, phone: null, email: null, instagram: null,
  source_channel: null, created_at: "2026-11-01T12:00:00Z", phone_e164: null, source_id: null, priority: null,
  pitch: null, source_status: null, source_phase: null, source_note: null, location: null,
  website: null, whatsapp_ok: null, source_url: null, source_checked_on: null, origin: null, booking_system: null, booking_system_name: null, ...p,
});
export const payment = (p: Partial<Payment> = {}): Payment => ({
  id: id(), project_id: null, deal_id: null, amount_cents: 0, currency: "SRD", type: "eindbetaling", status: "verwacht",
  date: "2026-12-10", ...p,
});
export const sub = (p: Partial<Subscription> = {}): Subscription => ({
  id: id(), contact_id: null, project_id: null, plan: "Hosting + onderhoud", amount_cents: 0, currency: "USD",
  start_date: "2026-01-01", status: "actief", ...p,
});
export const project = (p: Partial<Project> = {}): Project => ({
  id: id(), deal_id: null, name: "Salon Glow", type: "booking", stage: "bouw", deadline: null,
  github_repo: null, vercel_project: null, live_url: null, created_at: "2026-11-01T12:00:00Z", ...p,
});
export const touch = (p: Partial<Touchpoint> = {}): Touchpoint => ({
  id: id(), contact_id: "c1", channel: "whatsapp", direction: "uit", note: null, replied: false,
  at: "2026-12-01T12:00:00Z", deal_id: null, client_ref: null, ...p,
});
