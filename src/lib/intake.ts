import { z } from "zod";
import { normalizePhone } from "./phone";
import { SERVICE_TYPES } from "./types";

/** Contract van POST /api/prospect-intake (zie docs/prospect-intake.md). */
export const INTAKE_DAILY_LIMIT = 10;
export const INTAKE_MAX_BATCH = 10;
export const INTAKE_MAX_BYTES = 32_000;
export const INTAKE_TOKEN_RE = /^bpi_[A-Za-z0-9_-]{43}$/;
export const INTAKE_MAX_CHECK_AGE_DAYS = 30;

const URL_RE = /^https?:\/\/[a-z0-9.-]+\.[a-z]{2,}(:\d{1,5})?([/?#]\S*)?$/i;
const noCtrl = (s: string) => !/[\u0000-\u001f\u007f]/.test(s);
const text = (min: number, max: number) => z.string().trim().min(min).max(max).refine(noCtrl, "Geen stuurtekens");
const url = (max: number) => z.string().trim().max(max).regex(URL_RE, "Absolute http(s)-URL met domein");

export const IntakeContact = z.object({
  phone: z.string().trim().max(40).refine((v) => normalizePhone(v) !== null, "Ongeldig telefoonnummer").optional(),
  whatsapp: z.boolean().optional(),
  email: z.string().trim().max(254).regex(/^[^@\s]+@[^@\s]+\.[a-z]{2,}$/i, "Ongeldig e-mailadres").optional(),
  instagram: z.string().trim().regex(/^@?[A-Za-z0-9._]{1,30}$/, "Instagram-naam zonder link").optional(),
  website: url(300).optional(),
}).strict().refine((c) => !!(c.phone || c.email || c.instagram || c.website), "Minstens één openbaar contact");

export const IntakeItem = z.object({
  company: text(2, 120),
  industry: text(1, 80).optional(),
  location: text(2, 200),
  service_fit: z.enum(SERVICE_TYPES),
  fit_reason: text(10, 500),
  source_url: url(2000),
  source_checked_on: z.iso.date(),
  contact: IntakeContact,
}).strict();

export const IntakeRequest = z.object({
  prospects: z.array(IntakeItem).min(1).max(INTAKE_MAX_BATCH),
}).strict();

export type IntakeItemIn = z.infer<typeof IntakeItem>;
export type IntakeResult = { dag: string; ontvangen: number; nieuw: number; dubbel: number; limiet: number; resterend_vandaag: number };

/** Details van validatiefouten zonder ingestuurde waarden terug te geven. */
export function intakeIssues(err: z.ZodError) {
  return err.issues.slice(0, 20).map((i) => {
    const [, index, ...rest] = i.path;
    return { index: typeof index === "number" ? index : null, veld: rest.join(".") || String(i.path[0] ?? ""), reden: i.message };
  });
}

/** Zelfde normalisaties als de SQL-RPC. */
export const hostOf = (u: string | null | undefined) => u?.match(/^https?:\/\/(?:www\.)?([^/:?#]+)/i)?.[1]?.toLowerCase() ?? null;
export const igHandle = (v: string | null | undefined) => (v ? v.trim().replace(/^@+/, "").toLowerCase() || null : null);
