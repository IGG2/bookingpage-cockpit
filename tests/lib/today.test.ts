import { expect, test } from "vitest";
import { todayItems } from "@/lib/today";
import { deal, project } from "../fixtures";

const d = (p: Parameters<typeof deal>[0] = {}) => ({ ...deal(p), contact_name: "Salon Glow", last_touch_at: null as string | null });
const now = new Date("2026-12-11T15:00:00Z"); // 11 dec 12:00 SRT

test("22:00 Paramaribo voor vandaag is niet overdue", () => {
  const late = new Date("2026-12-12T01:00:00Z"); // 11 dec 22:00 SRT
  const [i] = todayItems([d({ next_action_date: "2026-12-11" })], [], late);
  expect(i.kind).toBe("followup");
  expect(i.overdue).toBe(false);
});
test("gisteren → overdue", () => expect(todayItems([d({ next_action_date: "2026-12-10" })], [], now)[0].overdue).toBe(true));
test("morgen → niet in lijst", () => expect(todayItems([d({ next_action_date: "2026-12-12" })], [], now)).toEqual([]));
test("open deal zonder datum → geen_stap, overdue", () => {
  const [i] = todayItems([d({ next_action_date: null })], [], now);
  expect(i.kind).toBe("geen_stap");
  expect(i.overdue).toBe(true);
  expect(i.detail).toBe("Geen volgende stap");
});
test("gewonnen deal zonder datum verschijnt niet", () => expect(todayItems([d({ stage: "gewonnen" })], [], now)).toEqual([]));
test("overdue eerst gesorteerd", () => {
  const items = todayItems([d({ next_action_date: "2026-12-11", next_action: "A" }), d({ next_action_date: "2026-12-09", next_action: "B" })], [], now);
  expect(items.map((i) => i.overdue)).toEqual([true, false]);
});
test("offerte-detail met dagen sinds laatste contact", () => {
  const x = { ...d({ stage: "offerte", next_action_date: "2026-12-11" }), last_touch_at: "2026-12-07T15:00:00Z" };
  expect(todayItems([x], [], now)[0].detail).toBe("Offerte verstuurd, al 4 dagen geen reactie");
});
test("projectdeadline binnen 7 dagen", () => {
  const [i] = todayItems([], [project({ deadline: "2026-12-15" })], now);
  expect(i.kind).toBe("deadline");
  expect(i.href).toBe("/projecten#project-id-9");
});
test("project live met deadline morgen verschijnt niet", () =>
  expect(todayItems([], [project({ stage: "live", deadline: "2026-12-12" })], now)).toEqual([]));
