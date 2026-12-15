import { expect, test } from "vitest";
import { inDailySalesWork, matchesSalesSearch } from "@/lib/sales";
import { reminderDue, reminderState } from "@/lib/reminders";

test("een actief boekingssysteem komt pas terug met een geplande vervolgactie", () => {
  const deal = { contact_booking_system: "heeft" as const, next_action: null, next_action_date: null };
  expect(inDailySalesWork(deal)).toBe(false);
  expect(inDailySalesWork({ ...deal, next_action: "Demo voorbereiden" })).toBe(false);
  expect(inDailySalesWork({ ...deal, next_action: "Demo voorbereiden", next_action_date: "2026-12-15" })).toBe(true);
  expect(inDailySalesWork({ ...deal, contact_booking_system: null })).toBe(true);
  expect(matchesSalesSearch("são salon", ["Salon", "São Paulo"])).toBe(true);
  expect(matchesSalesSearch("salon wanica", ["Salon", "São Paulo"])).toBe(false);
});

test("een eerste pitch mag één herinnering krijgen na zeven Surinaamse kalenderdagen", () => {
  const pitch = { direction: "uit" as const, channel: "whatsapp" as const, at: "2026-12-08T14:00:00Z",
    note: "Eerste WhatsApp-pitch voor boekingssysteem met twee demo’s" };
  expect(reminderDue(reminderState("benaderd", [pitch], new Date("2026-12-15T02:59:00Z")))).toBe(false);
  expect(reminderDue(reminderState("benaderd", [pitch], new Date("2026-12-15T03:00:00Z")))).toBe(true);
  const next = { ...pitch, at: "2026-12-15T18:00:00Z", note: "Herinnering verstuurd (1)" };
  expect(reminderDue(reminderState("benaderd", [pitch, next], new Date("2026-12-24T10:00:00Z")))).toBe(false);
  expect(reminderState("benaderd", [pitch, { ...next, direction: "in" }], new Date("2026-12-15T22:00:00Z"))).toBeNull();
});
