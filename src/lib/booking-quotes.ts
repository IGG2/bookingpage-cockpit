import { z } from "zod";
import { formatMoney } from "./money";
import { BOOKING_PLAN_IDS, DEFAULT_BOOK, Label, OptionId, Price, type PriceBook } from "./pricing";
export { BOOKING_PLANS, BOOKING_EXTRAS, BOOKING_CUSTOM, BOOKING_PLAN_IDS, BOOKING_CUSTOM_IDS } from "./pricing";

export const BookingQuoteSelection = z.object({
  plan: z.enum(BOOKING_PLAN_IDS),
  extraCalendars: z.number().int().min(0).max(100),
  reminders: z.boolean(),
  custom: z.array(OptionId).max(40).refine(ids => new Set(ids).size === ids.length),
  notes: z.string().trim().max(500),
  agreedPrice: z.object({ setup: Price, monthly: Price }).strict().optional(),
}).strict();

export type BookingQuoteSelection = z.infer<typeof BookingQuoteSelection>;
export const DEFAULT_BOOKING_QUOTE: BookingQuoteSelection = { plan: "basis", extraCalendars: 0, reminders: false, custom: [], notes: "" };

export const srd = (cents: number) => formatMoney({ cents, currency: "SRD" });

export function priceBookingQuote(input: BookingQuoteSelection, book: PriceBook = DEFAULT_BOOK) {
  const plan = book.plans[input.plan];
  const selected = book.options.filter(item => item.active && input.custom.includes(item.id));
  if (selected.length !== input.custom.length) throw new Error("Kies een beschikbare extra.");
  const extras = [
    { ...book.extras.calendar, quantity: input.extraCalendars },
    { ...book.extras.reminders, quantity: input.reminders && !plan.reminders ? 1 : 0 },
    ...selected.filter(item => !item.onRequest).map(item => ({ ...item, quantity: 1 })),
  ].filter(line => line.quantity > 0);
  const lines = [{ name: plan.name, setup: plan.setup, monthly: plan.monthly, quantity: 1 }, ...extras];
  const setup = input.agreedPrice?.setup ?? lines.reduce((total, line) => total + line.setup * line.quantity, 0);
  const monthly = input.agreedPrice?.monthly ?? lines.reduce((total, line) => total + line.monthly * line.quantity, 0);
  if (!Price.safeParse(setup).success || !Price.safeParse(monthly).success) throw new Error("Controleer de offertebedragen.");
  return { lines, setup, monthly, calendars: plan.calendars + input.extraCalendars, income: plan.income,
    reminders: plan.reminders || input.reminders, custom: selected.filter(item => item.onRequest).map(item => item.name) };
}

export function bookingQuoteText(customer: string, input: BookingQuoteSelection, book: PriceBook = DEFAULT_BOOK) {
  const offer = priceBookingQuote(input, book);
  const deposit = Math.floor(offer.setup / 2);
  const rows = offer.lines.map(line => `• ${line.quantity > 1 ? `${line.quantity} × ` : ""}${line.name} — ${srd(line.setup * line.quantity)} inrichting, ${srd(line.monthly * line.quantity)} per maand`);
  return [
    `Voor ${customer}`,
    "Boekingspagina in je huisstijl met diensten, beschikbare tijden, bevestiging op het scherm, wijzigen en annuleren en een afgeschermde beheeragenda.",
    ...rows,
    ...(input.agreedPrice ? ["De onderstaande totaalprijzen zijn de persoonlijke prijsafspraak voor deze offerte."] : []),
    `Agenda’s: ${offer.calendars}. Omzetdashboard: ${offer.income ? "inbegrepen" : "nee"}. Automatische WhatsApp-herinneringen: ${offer.reminders ? "na activering" : "nee"}.`,
    ...planDetails(input.plan, offer.income),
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

function planDetails(plan: BookingQuoteSelection["plan"], income: boolean) {
  if (plan === "team_plus" && income) return ["Eén locatie met een teamagenda, werktijden en toegangsrollen per medewerker, en omzet per medewerker."];
  if (plan === "team" || plan === "team_plus") return ["Eén locatie met een centrale teamagenda, werktijden en toegangsrollen per medewerker."];
  return [];
}

const NOTE_PREFIX = "Bookingpage.sr conceptofferte v1\n";
const SNAPSHOT_PREFIX = "Bookingpage.sr conceptofferte v2\n";
const Snapshot = z.object({ name: Label, setup: Price, monthly: Price }).strict();
const NoteMetadata = z.object({ dealId: z.uuid(), selection: BookingQuoteSelection }).strict();

export function bookingQuoteNote(dealId: string, selection: BookingQuoteSelection, text: string, book: PriceBook = DEFAULT_BOOK) {
  const { setup, monthly } = priceBookingQuote(selection, book);
  const snapshot = { name: book.plans[selection.plan].name, setup, monthly };
  return `${SNAPSHOT_PREFIX}${JSON.stringify({ dealId, selection, snapshot })}\n\n${text}`;
}

export function readBookingQuoteNote(body: string) {
  const legacy = body.startsWith(NOTE_PREFIX);
  if (!legacy && !body.startsWith(SNAPSHOT_PREFIX)) return null;
  const prefix = legacy ? NOTE_PREFIX : SNAPSHOT_PREFIX;
  const separator = body.indexOf("\n\n", prefix.length);
  if (separator === -1) return null;
  try {
    const raw = JSON.parse(body.slice(prefix.length, separator));
    const text = body.slice(separator + 2);
    if (!legacy) return { ...NoteMetadata.extend({ snapshot: Snapshot }).parse(raw), text };
    // v1 bewaarde de vaste tariefkeuze. Een later aangepaste prijslijst geldt alleen voor nieuwe offertes.
    const old = NoteMetadata.parse(raw);
    const { setup, monthly } = priceBookingQuote(old.selection, DEFAULT_BOOK);
    return { ...old, text, snapshot: { name: DEFAULT_BOOK.plans[old.selection.plan].name, setup, monthly } };
  } catch {
    return null;
  }
}

export type BookingDraft = NonNullable<ReturnType<typeof readBookingQuoteNote>> & { id: string; createdAt: string };
