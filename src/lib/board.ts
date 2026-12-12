import { reminderDue, type WaitState } from "./reminders";
import { STAGE_LABELS, type BookingSystem, type DealStage } from "./types";

/** Tabs van het pipeline-dashboard: de fases plus drie afgeleide weergaven. */
export const BOARD_TABS = ["bord", "nieuw", "prospect", "systeem", "benaderd", "wacht", "gesprek", "demo", "offerte", "saldo", "gewonnen", "verloren"] as const;
export type BoardTab = (typeof BOARD_TABS)[number];
export const TAB_LABELS: Record<BoardTab, string> = {
  bord: "Bord", ...STAGE_LABELS, systeem: "Heeft een systeem", wacht: "Wacht op reactie", saldo: "Saldo open",
} as Record<BoardTab, string>;

/** Kleurcode per fase/weergave (rand van kaart, kolomkop en tab). */
export const TAB_COLORS: Record<Exclude<BoardTab, "bord">, { dot: string; border: string; soft: string }> = {
  nieuw: { dot: "bg-sky-500", border: "border-l-sky-500", soft: "bg-sky-50" },
  prospect: { dot: "bg-slate-500", border: "border-l-slate-400", soft: "bg-slate-50" },
  systeem: { dot: "bg-fuchsia-500", border: "border-l-fuchsia-500", soft: "bg-fuchsia-50" },
  benaderd: { dot: "bg-indigo-500", border: "border-l-indigo-500", soft: "bg-indigo-50" },
  wacht: { dot: "bg-amber-500", border: "border-l-amber-500", soft: "bg-amber-50" },
  gesprek: { dot: "bg-violet-500", border: "border-l-violet-500", soft: "bg-violet-50" },
  demo: { dot: "bg-teal-500", border: "border-l-teal-500", soft: "bg-teal-50" },
  offerte: { dot: "bg-orange-500", border: "border-l-orange-500", soft: "bg-orange-50" },
  saldo: { dot: "bg-yellow-500", border: "border-l-yellow-500", soft: "bg-yellow-50" },
  gewonnen: { dot: "bg-emerald-600", border: "border-l-emerald-600", soft: "bg-emerald-50" },
  verloren: { dot: "bg-zinc-400", border: "border-l-zinc-400", soft: "bg-zinc-50" },
};
export const WAIT_COLORS = { wacht: "bg-amber-100! text-amber-900!", herinnering: "bg-orange-200! text-orange-900!", te_laat: "bg-red-600! text-white!" } as const;

export type BoardDeal = {
  stage: DealStage; wait: WaitState | null; outstanding_cents: number; received_cents: number;
  contact_booking_system: BookingSystem | null;
};

export function inTab(d: BoardDeal, tab: BoardTab): boolean {
  if (tab === "bord") return true;
  if (tab === "wacht") return d.wait !== null;
  // Open deals van salons die al een boekingssysteem gebruiken: andere pitch (overstappen of aanvullen).
  if (tab === "systeem") return d.contact_booking_system === "heeft" && d.stage !== "gewonnen" && d.stage !== "verloren";
  if (tab === "saldo") return d.received_cents > 0 && d.outstanding_cents > 0;
  return d.stage === tab;
}

export const SEGMENTS = ["alle", "geen", "heeft", "onbekend"] as const;
export type Segment = (typeof SEGMENTS)[number];
export const SEGMENT_LABELS: Record<Segment, string> = { alle: "Alle", geen: "Zonder systeem", heeft: "Heeft systeem", onbekend: "Onbekend" };
export const inSegment = (d: Pick<BoardDeal, "contact_booking_system">, s: Segment) =>
  s === "alle" || (s === "onbekend" ? d.contact_booking_system === null : d.contact_booking_system === s);

/** Aantallen per tab plus urgente herinneringen, voor de tabbalk. */
export function tabCounts(deals: BoardDeal[]) {
  const counts = Object.fromEntries(BOARD_TABS.map((t) => [t, deals.filter((d) => inTab(d, t)).length])) as Record<BoardTab, number>;
  return { counts, due: deals.filter((d) => reminderDue(d.wait)).length };
}
