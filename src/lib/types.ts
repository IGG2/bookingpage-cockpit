import type { SalesOutcome } from "./sales";

export const CURRENCIES = ["SRD", "USD"] as const;
export type Currency = (typeof CURRENCIES)[number];

export const DEAL_STAGES = ["nieuw", "prospect", "benaderd", "gesprek", "demo", "offerte", "gewonnen", "verloren"] as const;
export type DealStage = (typeof DEAL_STAGES)[number];

export const PROJECT_STAGES = ["intake", "design", "bouw", "review_klant", "live", "onderhoud"] as const;
export type ProjectStage = (typeof PROJECT_STAGES)[number];

export const TASK_WORKSTREAMS = ["klantwerk", "demos", "platform", "sales", "marketing", "beheer"] as const;
export type TaskWorkstream = (typeof TASK_WORKSTREAMS)[number];

export const TASK_STATUSES = ["te_doen", "bezig", "wacht_op_feedback", "geblokkeerd", "afgerond"] as const;
export type TaskStatus = (typeof TASK_STATUSES)[number];

export const TASK_PRIORITIES = ["hoog", "normaal", "laag"] as const;
export type TaskPriority = (typeof TASK_PRIORITIES)[number];

export const SERVICE_TYPES = ["booking", "bestel", "reservering", "webshop", "website"] as const;
export type ServiceType = (typeof SERVICE_TYPES)[number];

export const CHANNELS = ["whatsapp", "instagram", "facebook", "tiktok", "mail", "telefoon", "persoonlijk"] as const;
export type Channel = (typeof CHANNELS)[number];

export const BOOKING_SYSTEMS = ["geen", "heeft"] as const;
export type BookingSystem = (typeof BOOKING_SYSTEMS)[number];
export const BOOKING_SYSTEM_LABELS: Record<BookingSystem, string> = { geen: "Nog geen systeem", heeft: "Heeft al een systeem" };

export type PaymentType = "aanbetaling" | "eindbetaling" | "maandelijks";
export type PaymentStatus = "verwacht" | "ontvangen";
export type SubscriptionStatus = "actief" | "gepauzeerd" | "gestopt";

/** Datums als ISO-string 'YYYY-MM-DD'; tijdstempels als volledige ISO-string. */
export type Contact = {
  id: string; name: string; company: string | null; industry: string | null; phone: string | null;
  email: string | null; instagram: string | null; source_channel: Channel | null; created_at: string;
  /** Genormaliseerd nummer (E.164), uniek per werkruimte; gezet door database/service. */
  phone_e164: string | null;
  /** Bronvelden uit de prospectlijst; een herimport vult alleen lege velden aan. */
  source_id: string | null; priority: "A" | "B" | "C" | "D" | "X" | null; pitch: string | null;
  source_status: string | null; source_phase: string | null; source_note: string | null; location: string | null;
  /** Publieke kanalen en bron (prospect-intake). whatsapp_ok: false = nummer is niet als WhatsApp getoond. */
  website: string | null; whatsapp_ok: boolean | null; source_url: string | null; source_checked_on: string | null;
  origin: "intake" | null;
  /** Segment: heeft de zaak al een boekings-/bestelsysteem? null = onbekend. */
  booking_system: BookingSystem | null; booking_system_name: string | null;
};
export type Deal = {
  id: string; contact_id: string; service: ServiceType | null; value_cents: number; currency: Currency;
  stage: DealStage; probability: number; next_action: string | null; next_action_date: string | null;
  expected_close: string | null; created_at: string;
  /** Moment waarop de deal naar 'gewonnen' ging (null als niet gewonnen). */
  won_at: string | null;
  /** Door de gebruiker gekozen contactkanaal en instructie voor de volgende stap. */
  outreach_channel: Channel | null; outreach_note: string | null;
  /** Sinds wanneer de deal in de huidige fase staat (databasetrigger). */
  stage_changed_at: string;
  /** true = ingangsdatum onbekend (historische fase of direct in een latere fase aangemaakt): benadering. */
  stage_since_estimated: boolean;
  demo_url?: string | null;
  demo_booked_on?: string | null;
  demo_sent_on?: string | null;
  quote_url?: string | null;
};
export type Touchpoint = {
  id: string; contact_id: string; channel: Channel; direction: "in" | "uit"; note: string | null;
  replied: boolean; at: string;
  /** Deal waarvoor het contactmoment is vastgelegd en de eenmalige referentie van de client (idempotent). */
  deal_id: string | null; client_ref: string | null;
  sales_outcome?: SalesOutcome | null;
};
export const SOURCE_PROBLEMS = ["niet_bereikbaar", "toegang_geweigerd", "geen_resultaten", "verouderd", "anders"] as const;
export type SourceProblem = (typeof SOURCE_PROBLEMS)[number];
export const SOURCE_PROBLEM_LABELS: Record<SourceProblem, string> = {
  niet_bereikbaar: "niet bereikbaar", toegang_geweigerd: "toegang geweigerd", geen_resultaten: "geen resultaten",
  verouderd: "verouderde gegevens", anders: "ander probleem",
};
/** Eén uitvoering van de dagelijkse Claude-intake (alleen tellingen en verslag, geen contactgegevens). */
export type IntakeRun = {
  id: string; at: string; dag: string; ontvangen: number; nieuw: number; dubbel: number; limiet: number;
  overgeslagen: number | null; focus_bron: string | null; focus_wijk: string | null; focus_branche: string | null;
  bronproblemen: { bron: string; reden: SourceProblem }[]; met_verslag: boolean;
};
export type Project = {
  id: string; deal_id: string | null; name: string; type: ServiceType | null; stage: ProjectStage;
  intake_materials?: string | null;
  deadline: string | null; github_repo: string | null; vercel_project: string | null; live_url: string | null;
  created_at: string;
};
export type Task = {
  id: string;
  project_id: string | null;
  title: string;
  workstream: TaskWorkstream;
  status: TaskStatus;
  priority: TaskPriority;
  due_date: string | null;
  next_step: string | null;
  source_url: string | null;
  import_key: string | null;
  created_at: string;
  updated_at: string;
};
export type CustomerAppointment = {
  id: string; contact_id: string; title: string; scheduled_on: string; scheduled_time: string | null;
  status: "gepland" | "afgerond" | "geannuleerd"; note: string | null; created_at: string;
};
export type Payment = {
  id: string; project_id: string | null; deal_id: string | null; amount_cents: number; currency: Currency; type: PaymentType;
  status: PaymentStatus; date: string;
};
export type Subscription = {
  id: string; contact_id: string | null; project_id: string | null; plan: string; amount_cents: number;
  currency: Currency; start_date: string; status: SubscriptionStatus;
};
export type FxRate = { id?: string; date: string; usd_to_srd: number };
export type Goal = { id: string; title: string; target: number; current: number; deadline: string; created_at: string };
export type RoutineCheck = { date: string; done: boolean };
export type Note = { id: string; contact_id: string | null; body: string; created_at: string };

export const STAGE_LABELS: Record<DealStage, string> = {
  nieuw: "Nieuw", prospect: "Prospects", benaderd: "Benaderd", gesprek: "Gesprek", demo: "Demo", offerte: "Offerte", gewonnen: "Gewonnen", verloren: "Verloren",
};
export const PROJECT_STAGE_LABELS: Record<ProjectStage, string> = {
  intake: "Intake", design: "Design", bouw: "Bouw", review_klant: "Review klant", live: "Live", onderhoud: "Onderhoud",
};
export const TASK_WORKSTREAM_LABELS: Record<TaskWorkstream, string> = {
  klantwerk: "Klantprojecten", demos: "Demo’s", platform: "Platform", sales: "Sales", marketing: "Marketing", beheer: "Technisch beheer",
};
export const TASK_STATUS_LABELS: Record<TaskStatus, string> = {
  te_doen: "Te doen", bezig: "Bezig", wacht_op_feedback: "Wacht op feedback", geblokkeerd: "Geblokkeerd", afgerond: "Afgerond",
};
export const TASK_PRIORITY_LABELS: Record<TaskPriority, string> = { hoog: "Hoog", normaal: "Normaal", laag: "Laag" };
export const CHANNEL_LABELS: Record<Channel, string> = {
  whatsapp: "WhatsApp", instagram: "Instagram", facebook: "Facebook", tiktok: "TikTok", mail: "Mail",
  telefoon: "Telefoon", persoonlijk: "Persoonlijk",
};
export const SERVICE_LABELS: Record<ServiceType, string> = {
  booking: "Bookingpage", bestel: "Bestelpage", reservering: "Reserveringspage", webshop: "Webshop", website: "Website",
};
