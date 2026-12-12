import { addDays, format, parseISO } from "date-fns";
import type { DealStage } from "./types";

/** Fases waarin een deal open is en je een contactmoment met vervolgactie vastlegt. */
export const OPEN_STAGES = ["nieuw", "prospect", "benaderd", "gesprek", "demo", "offerte"] as const satisfies readonly DealStage[];
export type OpenStage = (typeof OPEN_STAGES)[number];
export const isOpenStage = (s: DealStage): s is OpenStage => (OPEN_STAGES as readonly string[]).includes(s);

/** Voorstel voor de fase na dit contactmoment: eerste bericht → Benaderd; reactie op een benaderde prospect → Gesprek. */
export function suggestStage(stage: OpenStage, direction: "in" | "uit"): OpenStage {
  if (direction === "uit" && (stage === "nieuw" || stage === "prospect")) return "benaderd";
  if (direction === "in" && stage === "benaderd") return "gesprek";
  return stage;
}

/** Concrete vervolgactie per fase; de gebruiker bevestigt of past aan. */
export const NEXT_ACTION: Record<OpenStage, string> = {
  nieuw: "Eerste bericht sturen",
  prospect: "Eerste bericht sturen",
  benaderd: "Reactie opvolgen",
  gesprek: "Demo inplannen",
  demo: "Offerte sturen",
  offerte: "Offerte opvolgen",
};

/** Placeholder-teksten van import/intake die na een contactmoment nooit mogen blijven staan. */
const PLACEHOLDERS = ["kanaal en aanpak kiezen", "eerste bericht sturen", "opvolgen"];

/**
 * Voorstel voor de vervolgactie: blijft de fase gelijk en is de huidige actie al concreet, dan die; anders de standaard
 * voor de (nieuwe) fase. Zo verdwijnt "Kanaal en aanpak kiezen" zodra het eerste bericht is vastgelegd.
 */
export function suggestNextAction(current: { stage: OpenStage; next_action: string | null }, nextStage: OpenStage): string {
  const now = current.next_action?.trim() ?? "";
  if (nextStage === current.stage && now && !PLACEHOLDERS.includes(now.toLowerCase())) return now;
  return NEXT_ACTION[nextStage];
}

/** Standaard over hoeveel kalenderdagen je opvolgt, per fase na het contactmoment. */
export const FOLLOW_UP_DAYS: Record<OpenStage, number> = { nieuw: 1, prospect: 1, benaderd: 2, gesprek: 2, demo: 3, offerte: 3 };

export const plusDays = (day: string, n: number) => format(addDays(parseISO(day), n), "yyyy-MM-dd");

/** Contact (met eventueel de open deal) waarvoor je een contactmoment vastlegt. */
export type MomentTarget = {
  contactId: string; name: string;
  deal?: { id: string; stage: DealStage; next_action: string | null; next_action_date: string | null; outreach_note: string | null } | null;
};

/** Doel voor het venster vanuit een Pipeline-kaart: precies deze deal. */
export const dealTarget = (d: { id: string; contact_id: string; contact_name: string; stage: DealStage; next_action: string | null; next_action_date: string | null; outreach_note: string | null }): MomentTarget => ({
  contactId: d.contact_id, name: d.contact_name,
  deal: { id: d.id, stage: d.stage, next_action: d.next_action, next_action_date: d.next_action_date, outreach_note: d.outreach_note },
});
