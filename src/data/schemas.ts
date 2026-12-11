import { z } from "zod";
import { CHANNELS, CURRENCIES, DEAL_STAGES, PROJECT_STAGES, SERVICE_TYPES } from "@/lib/types";

const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Datum als JJJJ-MM-DD");
const cents = z.number().int().nonnegative();
const text = z.string().trim().min(1, "Verplicht");
const opt = z.string().trim().optional().transform((v) => (v ? v : null));

export const QuickAddLeadInput = z.object({ name: text, phone: opt, channel: z.enum(CHANNELS) });
export const TouchpointInput = z.object({
  contactId: text, channel: z.enum(CHANNELS), direction: z.enum(["in", "uit"]), note: opt,
  replied: z.boolean().optional(), nextActionDate: day.optional(),
});
export const DealPatch = z.object({
  service: z.enum(SERVICE_TYPES).nullable(), value_cents: cents, currency: z.enum(CURRENCIES),
  stage: z.enum(DEAL_STAGES), probability: z.number().int().min(0).max(100), next_action: z.string().nullable(),
  next_action_date: day.nullable(), expected_close: day.nullable(),
}).partial();
const optMatch = (re: RegExp, msg: string) => opt.refine((v) => v === null || re.test(v), msg);
export const ProjectInput = z.object({
  name: text, type: z.enum(SERVICE_TYPES).nullable().optional(), stage: z.enum(PROJECT_STAGES).optional(),
  deadline: day.nullable().optional(),
  github_repo: optMatch(/^[\w.-]+\/[\w.-]+$/, "Gebruik eigenaar/naam"),
  vercel_project: optMatch(/^[\w.-]+$/, "Ongeldige Vercel-projectnaam"),
  live_url: optMatch(/^https?:\/\/\S+$/i, "URL moet met http(s):// beginnen"),
});
export const PaymentInput = z.object({
  project_id: z.string().nullable().optional(), amount_cents: cents, currency: z.enum(CURRENCIES),
  type: z.enum(["aanbetaling", "eindbetaling", "maandelijks"]), status: z.enum(["verwacht", "ontvangen"]), date: day,
});
export const SubscriptionInput = z.object({
  contact_id: z.string().nullable().optional(), project_id: z.string().nullable().optional(), plan: text,
  amount_cents: cents, currency: z.enum(CURRENCIES), start_date: day,
  status: z.enum(["actief", "gepauzeerd", "gestopt"]).optional(),
});
export const FxRateInput = z.object({ date: day, usd_to_srd: z.number().positive() });
export const GoalInput = z.object({ title: text, target: z.number().int().positive(), current: z.number().int().nonnegative().optional(), deadline: day });
export const NoteInput = z.object({ body: text, contact_id: z.string().nullable().optional() });

export type QuickAddLead = z.input<typeof QuickAddLeadInput>;
export type TouchpointIn = z.input<typeof TouchpointInput>;
