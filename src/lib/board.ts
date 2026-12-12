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
  nieuw: { dot: "bg-sys-blue", border: "border-sys-blue", soft: "bg-sys-blue/[0.06]" },
  prospect: { dot: "bg-sys-gray", border: "border-sys-gray", soft: "bg-sys-gray/[0.07]" },
  systeem: { dot: "bg-sys-purple", border: "border-sys-purple", soft: "bg-sys-purple/[0.06]" },
  benaderd: { dot: "bg-sys-indigo", border: "border-sys-indigo", soft: "bg-sys-indigo/[0.06]" },
  wacht: { dot: "bg-sys-orange", border: "border-sys-orange", soft: "bg-sys-orange/[0.07]" },
  gesprek: { dot: "bg-sys-pink", border: "border-sys-pink", soft: "bg-sys-pink/[0.05]" },
  demo: { dot: "bg-sys-teal", border: "border-sys-teal", soft: "bg-sys-teal/[0.07]" },
  offerte: { dot: "bg-sys-yellow", border: "border-sys-yellow", soft: "bg-sys-yellow/[0.09]" },
  saldo: { dot: "bg-sys-orange", border: "border-sys-orange", soft: "bg-sys-orange/[0.07]" },
  gewonnen: { dot: "bg-sys-green", border: "border-sys-green", soft: "bg-sys-green/[0.07]" },
  verloren: { dot: "bg-black/25", border: "border-black/25", soft: "bg-black/[0.035]" },
};
export const WAIT_COLORS = { wacht: "bg-sys-orange/15! text-[#9a5300]!", herinnering: "bg-sys-orange/30! text-[#8a3f00]!", te_laat: "bg-danger! text-white!" } as const;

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
