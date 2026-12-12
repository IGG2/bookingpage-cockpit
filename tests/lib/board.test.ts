import { expect, test } from "vitest";
import { BOARD_TABS, inSegment, inTab, tabCounts, type BoardDeal } from "@/lib/board";

const b = (p: Partial<BoardDeal>): BoardDeal => ({ stage: "nieuw", wait: null, outstanding_cents: 0, received_cents: 0, contact_booking_system: null, ...p });
const wait = (days: number) => ({ days, level: days >= 3 ? "te_laat" as const : days >= 2 ? "herinnering" as const : "wacht" as const, since: "", channel: "whatsapp" as const, reminders: 0, giveUp: false });

test("tabs: fases, Wacht op reactie (afgeleid) en Saldo open (aanbetaald, nog niet alles)", () => {
  const deals = [
    b({ stage: "nieuw" }), b({ stage: "prospect" }), b({ stage: "benaderd", wait: wait(1) }), b({ stage: "benaderd", wait: wait(3) }),
    b({ stage: "demo", received_cents: 100, outstanding_cents: 50 }), b({ stage: "gewonnen", received_cents: 100, outstanding_cents: 0 }),
  ];
  const { counts, due } = tabCounts(deals);
  expect(counts).toMatchObject({ bord: 6, nieuw: 1, prospect: 1, benaderd: 2, wacht: 2, demo: 1, saldo: 1, gewonnen: 1, verloren: 0 });
  expect(due).toBe(1);
  expect(BOARD_TABS).toContain("wacht");
  expect(inTab(b({ stage: "offerte", wait: wait(0) }), "wacht")).toBe(true);
});

test("segmenten: zonder systeem, heeft systeem, onbekend", () => {
  expect(inSegment(b({ contact_booking_system: "geen" }), "geen")).toBe(true);
  expect(inSegment(b({ contact_booking_system: "heeft" }), "geen")).toBe(false);
  expect(inSegment(b({}), "onbekend")).toBe(true);
  expect(inSegment(b({ contact_booking_system: "heeft" }), "alle")).toBe(true);
});
