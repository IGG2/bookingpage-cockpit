import { expect, test } from "vitest";
import { MAX_REMINDERS, REMINDER_NOTE, reminderDraftLink, reminderDue, reminderMessage, reminderState } from "@/lib/reminders";

const now = new Date("2026-12-12T15:00:00Z"); // 12:00 Paramaribo
const t = (at: string, direction: "in" | "uit" = "uit", note: string | null = null) => ({ at, direction, channel: "whatsapp" as const, note });

test("geen wachtstatus zonder uitgaand bericht, na een reactie, of in Nieuw/Prospects/afgesloten", () => {
  expect(reminderState("benaderd", [], now)).toBeNull();
  expect(reminderState("benaderd", [t("2026-12-08T12:00:00Z"), t("2026-12-09T12:00:00Z", "in")], now)).toBeNull();
  for (const s of ["nieuw", "prospect", "gewonnen", "verloren"] as const) expect(reminderState(s, [t("2026-12-01T12:00:00Z")], now)).toBeNull();
});

test("niveaus: 0–1 dag wacht, 2 dagen herinnering, 3+ te laat (kalender Paramaribo)", () => {
  expect(reminderState("benaderd", [t("2026-12-12T13:00:00Z")], now)).toMatchObject({ days: 0, level: "wacht" });
  expect(reminderState("benaderd", [t("2026-12-11T13:00:00Z")], now)).toMatchObject({ days: 1, level: "wacht" });
  expect(reminderState("benaderd", [t("2026-12-10T13:00:00Z")], now)).toMatchObject({ days: 2, level: "herinnering" });
  expect(reminderState("offerte", [t("2026-12-09T13:00:00Z")], now)).toMatchObject({ days: 3, level: "te_laat" });
  // 02:30 UTC op 10 dec = 23:30 op 9 dec in Paramaribo → 3 dagen
  expect(reminderState("benaderd", [t("2026-12-10T02:30:00Z")], now)?.days).toBe(3);
  expect(reminderDue(reminderState("benaderd", [t("2026-12-11T13:00:00Z")], now))).toBe(false);
  expect(reminderDue(reminderState("benaderd", [t("2026-12-10T13:00:00Z")], now))).toBe(true);
});

test("herinneringen tellen sinds de laatste reactie; na het maximum: opgeven voorstellen", () => {
  const base = [t("2026-12-01T12:00:00Z"), t("2026-12-02T12:00:00Z", "in"), t("2026-12-03T12:00:00Z")];
  const one = reminderState("benaderd", [...base, t("2026-12-05T12:00:00Z", "uit", `${REMINDER_NOTE} (1)`)], now)!;
  expect(one).toMatchObject({ reminders: 1, giveUp: false });
  const two = reminderState("benaderd", [...base, t("2026-12-05T12:00:00Z", "uit", `${REMINDER_NOTE} (1)`), t("2026-12-08T12:00:00Z", "uit", `${REMINDER_NOTE} (2)`)], now)!;
  expect(two).toMatchObject({ reminders: MAX_REMINDERS, giveUp: true });
  expect(reminderDue(two)).toBe(false);
});

test("herinneringsbericht past bij fase, segment en volgnummer", () => {
  const d = { contact_name: "Studio Fictief", service: "booking" as const };
  expect(reminderMessage({ ...d, stage: "demo" })).toMatch(/demo/);
  expect(reminderMessage({ ...d, stage: "offerte" })).toMatch(/offerte/);
  expect(reminderMessage({ ...d, stage: "benaderd", booking_system: "heeft" })).toMatch(/al een systeem/);
  expect(reminderMessage({ ...d, stage: "benaderd", booking_system: "geen" })).toMatch(/terug op mijn bericht/);
  expect(reminderMessage({ ...d, stage: "benaderd" }, 2)).toMatch(/laatste berichtje/);
});

test("concept gebruikt het oorspronkelijke kanaal en respecteert de WhatsApp-instelling", () => {
  const contact = {
    contact_phone_e164: "+5975550112", contact_whatsapp_ok: false,
    contact_email: "studio@example.com", contact_instagram: null,
  };
  expect(reminderDraftLink("whatsapp", contact, "Test")).toBeNull();
  expect(reminderDraftLink("telefoon", contact, "Test")).toBeNull();
  expect(reminderDraftLink("mail", contact, "Test")).toMatch(/^mailto:studio/);
  expect(reminderDraftLink("whatsapp", { ...contact, contact_whatsapp_ok: true }, "Test")).toMatch(/^https:\/\/wa.me\//);
});

test("een inkomende reactie krijgt bij identieke tijdstempel voorrang boven een uitgaand bericht", () => {
  const at="2026-12-08T12:00:00Z";
  expect(reminderState("benaderd",[t(at,"in"),t(at,"uit")],now)).toBeNull();
  expect(reminderState("benaderd",[t(at,"uit"),t(at,"in")],now)).toBeNull();
});
