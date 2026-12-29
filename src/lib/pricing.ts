import { z } from "zod";
import { parseAmount } from "./money";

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

export const Price = z.number().int().min(0).max(99_999_999_999);
export const Label = z.string().trim().min(1).max(80).regex(/^[^\r\n]+$/);
const Rate = z.object({ name: Label, setup: Price, monthly: Price }).strict();
const Package = Rate.extend({ calendars: z.number().int().min(1).max(100), income: z.boolean(), reminders: z.boolean() });
export const OptionId = z.union([z.enum(BOOKING_CUSTOM_IDS), z.uuid()]);
const Option = Rate.extend({ id: OptionId, onRequest: z.boolean(), active: z.boolean() });

export const PriceBook = z.object({
  plans: z.object({ basis: Package, business: Package, team: Package, team_plus: Package }).strict(),
  extras: z.object({ calendar: Rate, reminders: Rate }).strict(),
  options: z.array(Option).max(40),
}).strict().refine(book => {
  const names = [...Object.values(book.plans), ...Object.values(book.extras), ...book.options]
    .map(row => row.name.toLocaleLowerCase("nl"));
  return new Set(names).size === names.length && new Set(book.options.map(row => row.id)).size === book.options.length;
}, "Geef elk pakket en elke optie een eigen naam.");

export type PriceBook = z.infer<typeof PriceBook>;
export const DEFAULT_BOOK: PriceBook = {
  plans: BOOKING_PLANS,
  extras: BOOKING_EXTRAS,
  options: BOOKING_CUSTOM_IDS.map(id => ({
    id, name: BOOKING_CUSTOM[id], setup: 0, monthly: 0, onRequest: true, active: true,
  })),
};

export type CurrentBook = { book: PriceBook; version: string; individual: boolean };

// Accepteer Nederlandse notatie en puntdecimalen, maar rond ongeldige invoer nooit stilzwijgend af.
export function readPrice(value: string) {
  const text = value.trim();
  if (!/^(?:\d+(?:[.,]\d{1,2})?|\d{1,3}(?:\.\d{3})+(?:,\d{1,2})?)$/.test(text)) return NaN;
  return parseAmount(text);
}

export function priceField(cents: number) {
  return Number.isFinite(cents) ? (cents / 100).toFixed(2).replace(".", ",") : "";
}
