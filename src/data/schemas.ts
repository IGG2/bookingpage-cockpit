import { z } from "zod";
import { isSystemNote } from "@/lib/customer-notes";
import { BOOKING_SYSTEMS, CHANNELS, CURRENCIES, DEAL_STAGES, PROJECT_STAGES, SERVICE_TYPES, TASK_PRIORITIES, TASK_STATUSES, TASK_WORKSTREAMS } from "@/lib/types";

const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Datum als JJJJ-MM-DD");
const cents = z.number().int().nonnegative();
const text = z.string().trim().min(1, "Verplicht");
const opt = z.string().trim().optional().transform((v) => (v ? v : null));

export const QuickAddLeadInput = z.object({ name: text, phone: opt, channel: z.enum(CHANNELS), activeSystems: z.boolean().optional() });
export const TouchpointInput = z.object({
  contactId: text, channel: z.enum(CHANNELS), direction: z.enum(["in", "uit"]), note: opt,
  replied: z.boolean().optional(), nextActionDate: day.optional(),
});
/** Contactmoment met (voor een open deal) bevestigde fase en gedateerde vervolgactie; ref maakt het idempotent. */
export const ContactMomentInput = z.object({
  ref: z.uuid(),
  contactId: z.uuid(),
  dealId: z.uuid().optional(),
  channel: z.enum(CHANNELS),
  direction: z.enum(["in", "uit"]),
  note: z.string().trim().max(1000).optional().transform((v) => v || null),
  replied: z.boolean().default(false),
  stage: z.enum(["nieuw", "prospect", "benaderd", "gesprek", "demo", "offerte"]).optional(),
  nextAction: z.string().trim().min(2, "Vul een concrete vervolgactie in").max(200).refine((v) => !/[\u0000-\u001f\u007f]/.test(v)).optional(),
  nextActionDate: day.optional(),
}).refine((v) => !v.dealId || (v.stage && v.nextAction && v.nextActionDate), { message: "Bevestig fase, vervolgactie en datum", path: ["nextAction"] });
export type ContactMomentIn = z.input<typeof ContactMomentInput>;

export const DealPatch = z.object({
  service: z.enum(SERVICE_TYPES).nullable(), value_cents: cents, currency: z.enum(CURRENCIES),
  stage: z.enum(DEAL_STAGES), probability: z.number().int().min(0).max(100), next_action: z.string().nullable(),
  next_action_date: day.nullable(), expected_close: day.nullable(),
  outreach_channel: z.enum(CHANNELS).nullable(), outreach_note: z.string().trim().max(500).nullable().transform((v) => v || null),
}).partial();
const optMatch = (re: RegExp, msg: string) => opt.refine((v) => v === null || re.test(v), msg);
export const ProjectInput = z.object({
  name: text, type: z.enum(SERVICE_TYPES).nullable().optional(), stage: z.enum(PROJECT_STAGES).optional(),
  deadline: day.nullable().optional(),
  intake_materials: z.string().trim().max(1000).transform((value) => value || null).optional(),
  github_repo: optMatch(/^[\w.-]+\/[\w.-]+$/, "Gebruik eigenaar/naam"),
  vercel_project: optMatch(/^[\w.-]+$/, "Ongeldige Vercel-projectnaam"),
  live_url: optMatch(/^https?:\/\/\S+$/i, "URL moet met http(s):// beginnen"),
});
export const PaymentInput = z.object({
  project_id: z.string().nullable().optional(), deal_id: z.string().nullable().optional(), amount_cents: cents, currency: z.enum(CURRENCIES),
  type: z.enum(["aanbetaling", "eindbetaling", "maandelijks"]), status: z.enum(["verwacht", "ontvangen"]), date: day,
});
export const ContactSegmentPatch = z.object({
  booking_system: z.enum(BOOKING_SYSTEMS).nullable(),
  booking_system_name: z.string().trim().max(60).nullable().transform((v) => v || null),
}).partial();
export const SubscriptionInput = z.object({
  contact_id: z.string().nullable().optional(), project_id: z.string().nullable().optional(), plan: text,
  amount_cents: cents, currency: z.enum(CURRENCIES), start_date: day,
  status: z.enum(["actief", "gepauzeerd", "gestopt"]).optional(),
});
export const FxRateInput = z.object({ date: day, usd_to_srd: z.number().positive() });
export const GoalInput = z.object({ title: text, target: z.number().int().positive(), current: z.number().int().nonnegative().optional(), deadline: day });
export const NoteInput = z.object({ body: text.refine(body => !isSystemNote(body)) });

export const TaskStatusInput = z.enum(TASK_STATUSES);
export const TaskInput = z.object({
  title: text.max(160),
  workstream: z.enum(TASK_WORKSTREAMS),
  status: TaskStatusInput.default("te_doen"),
  priority: z.enum(TASK_PRIORITIES).default("normaal"),
  project_id: z.uuid().nullable().default(null),
  due_date: z.iso.date().nullable().default(null),
  next_step: z.string().trim().max(500).nullable().default(null).transform((value) => value || null),
  source_url: z.string().trim().max(2000).pipe(z.url({ protocol: /^https?$/ })).nullable().default(null),
});

export const TaskImportInput = z.object({
  version: z.literal(1),
  tasks: z.array(TaskInput.omit({ project_id: true }).extend({
    import_key: z.string().regex(/^[a-z0-9][a-z0-9/_-]{0,119}$/).refine(v => !v.startsWith("tpl/"), "Deze sleutel is gereserveerd voor Cockpit-templates."),
  })).min(1).max(200),
});

export type QuickAddLead = z.input<typeof QuickAddLeadInput>;
export type TouchpointIn = z.input<typeof TouchpointInput>;
export type TaskIn = z.input<typeof TaskInput>;
