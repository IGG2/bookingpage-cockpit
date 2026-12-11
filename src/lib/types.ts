export const CURRENCIES = ["SRD", "USD"] as const;
export type Currency = (typeof CURRENCIES)[number];

export const DEAL_STAGES = ["nieuw", "benaderd", "gesprek", "offerte", "gewonnen", "verloren"] as const;
export type DealStage = (typeof DEAL_STAGES)[number];

export const PROJECT_STAGES = ["intake", "design", "bouw", "review_klant", "live", "onderhoud"] as const;
export type ProjectStage = (typeof PROJECT_STAGES)[number];

export const SERVICE_TYPES = ["booking", "bestel", "reservering", "webshop", "website"] as const;
export type ServiceType = (typeof SERVICE_TYPES)[number];

export const CHANNELS = ["whatsapp", "instagram", "facebook", "tiktok", "mail", "telefoon", "persoonlijk"] as const;
export type Channel = (typeof CHANNELS)[number];

export type PaymentType = "aanbetaling" | "eindbetaling" | "maandelijks";
export type PaymentStatus = "verwacht" | "ontvangen";
export type SubscriptionStatus = "actief" | "gepauzeerd" | "gestopt";

/** Datums als ISO-string 'YYYY-MM-DD'; tijdstempels als volledige ISO-string. */
export type Contact = {
  id: string; name: string; company: string | null; industry: string | null; phone: string | null;
  email: string | null; instagram: string | null; source_channel: Channel | null; created_at: string;
};
export type Deal = {
  id: string; contact_id: string; service: ServiceType | null; value_cents: number; currency: Currency;
  stage: DealStage; probability: number; next_action: string | null; next_action_date: string | null;
  expected_close: string | null; created_at: string;
};
export type Touchpoint = {
  id: string; contact_id: string; channel: Channel; direction: "in" | "uit"; note: string | null;
  replied: boolean; at: string;
};
export type Project = {
  id: string; deal_id: string | null; name: string; type: ServiceType | null; stage: ProjectStage;
  deadline: string | null; github_repo: string | null; vercel_project: string | null; live_url: string | null;
  created_at: string;
};
export type Payment = {
  id: string; project_id: string | null; amount_cents: number; currency: Currency; type: PaymentType;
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
  nieuw: "Nieuw", benaderd: "Benaderd", gesprek: "Gesprek", offerte: "Offerte", gewonnen: "Gewonnen", verloren: "Verloren",
};
export const PROJECT_STAGE_LABELS: Record<ProjectStage, string> = {
  intake: "Intake", design: "Design", bouw: "Bouw", review_klant: "Review klant", live: "Live", onderhoud: "Onderhoud",
};
export const CHANNEL_LABELS: Record<Channel, string> = {
  whatsapp: "WhatsApp", instagram: "Instagram", facebook: "Facebook", tiktok: "TikTok", mail: "Mail",
  telefoon: "Telefoon", persoonlijk: "Persoonlijk",
};
export const SERVICE_LABELS: Record<ServiceType, string> = {
  booking: "Bookingpage", bestel: "Bestelpage", reservering: "Reserveringspage", webshop: "Webshop", website: "Website",
};
