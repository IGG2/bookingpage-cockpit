import { z } from "zod";
import { formatMoney } from "./money";

export const BOOKING_PLANS = {
  basis: { name: "Basis", calendars: 1, setup: 250_000, monthly: 45_000, income: false, reminders: false },
  business: { name: "Business", calendars: 1, setup: 350_000, monthly: 65_000, income: true, reminders: false },
  team: { name: "Team", calendars: 3, setup: 650_000, monthly: 100_000, income: true, reminders: false },
  team_plus: { name: "Team Plus", calendars: 5, setup: 750_000, monthly: 145_000, income: true, reminders: true },
} as const;

export const BOOKING_EXTRAS = {
  calendar: { name: "Extra agenda", setup: 50_000, monthly: 17_500 },
  reminders: { name: "Automatische WhatsApp-herinneringen", setup: 100_000, monthly: 30_000 },
} as const;

export const BOOKING_CUSTOM = {
  location: "Extra vestiging", domain: "Eigen domein", sync: "Agendasynchronisatie", deposit: "Online aanbetalingen",
} as const;

export const BOOKING_PLAN_IDS = Object.keys(BOOKING_PLANS) as (keyof typeof BOOKING_PLANS)[];
export const BOOKING_CUSTOM_IDS = Object.keys(BOOKING_CUSTOM) as (keyof typeof BOOKING_CUSTOM)[];

export const BookingQuoteSelection = z.object({
  plan: z.enum(BOOKING_PLAN_IDS),
  extraCalendars: z.number().int().min(0).max(100),
  reminders: z.boolean(),
  custom: z.array(z.enum(BOOKING_CUSTOM_IDS)).max(BOOKING_CUSTOM_IDS.length),
  notes: z.string().trim().max(500),
}).strict();

export type BookingQuoteSelection = z.infer<typeof BookingQuoteSelection>;
export const DEFAULT_BOOKING_QUOTE: BookingQuoteSelection = { plan: "basis", extraCalendars: 0, reminders: false, custom: [], notes: "" };

export const srd = (cents: number) => formatMoney({ cents, currency: "SRD" });

export function priceBookingQuote(input: BookingQuoteSelection) {
  const plan = BOOKING_PLANS[input.plan];
  const extras = [
    { ...BOOKING_EXTRAS.calendar, quantity: input.extraCalendars },
    { ...BOOKING_EXTRAS.reminders, quantity: input.reminders && !plan.reminders ? 1 : 0 },
  ].filter(line => line.quantity > 0);
  const lines = [{ name: plan.name, setup: plan.setup, monthly: plan.monthly, quantity: 1 }, ...extras];
  const setup = lines.reduce((total, line) => total + line.setup * line.quantity, 0);
  const monthly = lines.reduce((total, line) => total + line.monthly * line.quantity, 0);
  return { lines, setup, monthly, calendars: plan.calendars + input.extraCalendars, income: plan.income,
    reminders: plan.reminders || input.reminders, custom: BOOKING_CUSTOM_IDS.filter(key => input.custom.includes(key)).map(key => BOOKING_CUSTOM[key]) };
}

export function bookingQuoteText(customer: string, input: BookingQuoteSelection) {
  const offer = priceBookingQuote(input);
  const deposit = Math.floor(offer.setup / 2);
  const rows = offer.lines.map(line => `• ${line.quantity > 1 ? `${line.quantity} × ` : ""}${line.name} — ${srd(line.setup * line.quantity)} inrichting, ${srd(line.monthly * line.quantity)} per maand`);
  return [
    `Voor ${customer}`,
    "Boekingspagina in je huisstijl met diensten, beschikbare tijden, bevestiging op het scherm, wijzigen en annuleren en een afgeschermde beheeragenda.",
    ...rows,
    `Agenda’s: ${offer.calendars}. Omzetdashboard: ${offer.income ? "inbegrepen" : "nee"}. Automatische WhatsApp-herinneringen: ${offer.reminders ? "na activering" : "nee"}.`,
    ...planDetails(input.plan),
    ...(offer.income ? ["Het omzetdashboard toont geplande omzet, geregistreerde ontvangsten en openstaande bedragen. CSV-export is inbegrepen."] : []),
    ...(offer.reminders ? ["WhatsApp-herinneringen vereisen een gekoppeld zakelijk nummer, goedgekeurde templates en een verzendtest. Eventuele berichtkosten worden apart berekend."] : []),
    ...(offer.custom.length ? [`Maatwerk op offerte, buiten de onderstaande totalen: ${offer.custom.join(", ")}.`] : []),
    "",
    `Totaal inrichting: ${srd(offer.setup)}`,
    `Abonnement vanaf livegang: ${srd(offer.monthly)} per maand`,
    `Betaalmomenten inrichting: ${srd(deposit)} bij opdracht en ${srd(offer.setup - deposit)} bij oplevering.`,
    "Inrichting omvat uitleg en twee correctierondes. Het abonnement omvat hosting, onderhoud en één kleine inhoudelijke wijziging tot 15 minuten per maand.",
    ...(input.notes.trim() ? ["", `Bijzonderheden: ${input.notes.trim()}`] : []),
  ].join("\n");
}

function planDetails(plan: BookingQuoteSelection["plan"]) {
  if (plan === "team_plus") return ["Eén locatie met een teamagenda, werktijden en toegangsrollen per medewerker, en omzet per medewerker."];
  if (plan === "team") return ["Eén locatie met een centrale teamagenda, werktijden en toegangsrollen per medewerker."];
  return [];
}

const NOTE_PREFIX = "Bookingpage.sr conceptofferte v1\n";
const NoteMetadata = z.object({ dealId: z.uuid(), selection: BookingQuoteSelection }).strict();

export function bookingQuoteNote(dealId: string, selection: BookingQuoteSelection, text: string) {
  return `${NOTE_PREFIX}${JSON.stringify({ dealId, selection })}\n\n${text}`;
}

export function readBookingQuoteNote(body: string) {
  if (!body.startsWith(NOTE_PREFIX)) return null;
  const separator = body.indexOf("\n\n", NOTE_PREFIX.length);
  if (separator === -1) return null;
  try {
    const metadata = NoteMetadata.safeParse(JSON.parse(body.slice(NOTE_PREFIX.length, separator)));
    return metadata.success ? { ...metadata.data, text: body.slice(separator + 2) } : null;
  } catch {
    return null;
  }
}
