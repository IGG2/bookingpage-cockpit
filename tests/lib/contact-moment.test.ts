import { expect, test } from "vitest";
import { FOLLOW_UP_DAYS, NEXT_ACTION, plusDays, suggestNextAction, suggestStage } from "@/lib/contact-moment";

test("fasevoorstel: eerste uitgaande bericht → Benaderd; reactie op Benaderd → Gesprek; anders gelijk", () => {
  expect(suggestStage("nieuw", "uit")).toBe("benaderd");
  expect(suggestStage("prospect", "uit")).toBe("benaderd");
  expect(suggestStage("benaderd", "in")).toBe("gesprek");
  expect(suggestStage("benaderd", "uit")).toBe("benaderd");
  expect(suggestStage("offerte", "in")).toBe("offerte");
});

test("vervolgactie: placeholder 'Kanaal en aanpak kiezen' wordt vervangen; concrete actie blijft bij gelijke fase", () => {
  expect(suggestNextAction({ stage: "nieuw", next_action: "Kanaal en aanpak kiezen" }, "benaderd")).toBe("Reactie opvolgen");
  expect(suggestNextAction({ stage: "nieuw", next_action: "Kanaal en aanpak kiezen" }, "nieuw")).toBe(NEXT_ACTION.nieuw);
  expect(suggestNextAction({ stage: "offerte", next_action: "Bellen over aanbetaling" }, "offerte")).toBe("Bellen over aanbetaling");
  expect(suggestNextAction({ stage: "gesprek", next_action: null }, "demo")).toBe("Offerte sturen");
});

test("datum: kalenderdagen optellen (geen tijdzoneverschuiving)", () => {
  expect(plusDays("2026-12-14", FOLLOW_UP_DAYS.benaderd)).toBe("2026-12-16");
  expect(plusDays("2026-12-31", 1)).toBe("2027-01-01");
});
