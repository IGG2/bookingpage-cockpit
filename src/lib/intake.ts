import { z } from "zod";
import { normalizePhone } from "./phone";
import { SERVICE_TYPES, SOURCE_PROBLEMS } from "./types";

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

/** Verslag van de run (ook bij nul gevonden prospects): focus van de dag, overgeslagen kandidaten en bronproblemen. */
export const IntakeReport = z.object({
  focus: z.object({ bron: text(2, 120).optional(), wijk: text(2, 120).optional(), branche: text(2, 120).optional() }).strict().optional(),
  overgeslagen: z.number().int().min(0).max(999).optional(),
  bronproblemen: z.array(z.object({ bron: text(2, 120), reden: z.enum(SOURCE_PROBLEMS) }).strict()).max(10).optional(),
}).strict();

export const IntakeRequest = z.object({
  prospects: z.array(IntakeItem).max(INTAKE_MAX_BATCH),
  verslag: IntakeReport.optional(),
}).strict().refine((r) => r.prospects.length > 0 || r.verslag !== undefined, { message: "Lege lijst alleen met verslag", path: ["prospects"] });

export type IntakeReport = z.infer<typeof IntakeReport>;

export type IntakeItemIn = z.infer<typeof IntakeItem>;
export type IntakeResult = { dag: string; ontvangen: number; nieuw: number; dubbel: number; limiet: number; resterend_vandaag: number };

const KNOWN_FIELDS = new Set(["prospects", "company", "industry", "location", "service_fit", "fit_reason", "source_url",
  "source_checked_on", "contact", "phone", "whatsapp", "email", "instagram", "website",
  "verslag", "focus", "bron", "wijk", "branche", "overgeslagen", "bronproblemen", "reden"]);
const REASONS: Record<string, string> = {
  invalid_type: "Verkeerd type of ontbrekend veld", too_small: "Te kort of te weinig", too_big: "Te lang of te veel",
  invalid_format: "Ongeldig formaat", invalid_value: "Waarde niet toegestaan", custom: "Ongeldige waarde",
};

/**
 * Details van validatiefouten zonder iets van de aanvrager terug te kaatsen: geen waarden, geen onbekende veldnamen
 * (alleen veldnamen uit het contract) en alleen vaste foutteksten.
 */
export function intakeIssues(err: z.ZodError) {
  return err.issues.slice(0, 20).map((i) => {
    const [head, index, ...rest] = i.path;
    const parts = head === "verslag" ? i.path.filter((p) => typeof p === "string") : rest.length ? rest : i.path.slice(0, 1);
    const veld = parts.map((p) => (typeof p === "string" && KNOWN_FIELDS.has(p) ? p : "?")).join(".");
    const reden = i.code === "unrecognized_keys" ? "Onbekend veld niet toegestaan"
      : i.code === "custom" || (i.code === "invalid_format" && !/^Invalid/.test(i.message)) ? i.message
      : REASONS[i.code] ?? "Ongeldig";
    return { index: head !== "verslag" && typeof index === "number" ? index : null, veld, reden };
  });
}

/** Zelfde normalisaties als de SQL-RPC. */
/** Opslagvorm: schema en host in kleine letters, pad en query exact (SQL: public.website_canonical). */
export function canonicalWebsite(u: string | null | undefined) {
  const m = u?.match(/^([A-Za-z][A-Za-z0-9+.-]*):\/\/([^/?#]+)([\s\S]*)$/);
  return m ? `${m[1].toLowerCase()}://${m[2].toLowerCase()}${m[3]}` : null;
}
/** Ontdubbelsleutel: host zonder www. + exact pad, zonder query/hash/afsluitende slash (SQL: public.website_key). */
export function websiteKey(u: string | null | undefined) {
  const m = u?.match(/^[A-Za-z][A-Za-z0-9+.-]*:\/\/([^/?#]+)([^?#]*)/);
  return m ? m[1].toLowerCase().replace(/^www\./, "") + m[2].replace(/\/+$/, "") : null;
}
/** Paritygevallen voor TS ↔ SQL (tests/db). */
export const WEBSITE_CASES: [string, string, string][] = [
  ["https://voorbeeld.example", "https://voorbeeld.example", "voorbeeld.example"],
  ["HTTPS://WWW.Voorbeeld.Example/Boeken/?x=1#top", "https://www.voorbeeld.example/Boeken/?x=1#top", "voorbeeld.example/Boeken"],
  ["http://voorbeeld.example:8080/a//", "http://voorbeeld.example:8080/a//", "voorbeeld.example:8080/a"],
  ["https://social.example/salon.een", "https://social.example/salon.een", "social.example/salon.een"],
  ["https://social.example/salon.twee#x", "https://social.example/salon.twee#x", "social.example/salon.twee"],
  ["https://voorbeeld.example/?pagina=2", "https://voorbeeld.example/?pagina=2", "voorbeeld.example"],
];
export const igHandle = (v: string | null | undefined) => (v ? v.trim().replace(/^@+/, "").toLowerCase() || null : null);
