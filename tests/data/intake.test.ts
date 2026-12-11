import { beforeEach, expect, test } from "vitest";
import { MemoryRepo } from "@/data/memory-repo";
import { hashIntakeToken, newIntakeToken } from "@/data/intake";
import { getDashboardData } from "@/data/service";
import { INTAKE_TOKEN_RE, IntakeRequest, intakeIssues, type IntakeItemIn } from "@/lib/intake";

// Uitsluitend fictieve gegevens: 555-nummers en .example-domeinen.
const now = new Date("2026-12-11T15:00:00Z"); // 11:00 in Paramaribo
const item = (n: number, contact: IntakeItemIn["contact"] = { phone: `+597 555-0${100 + n}`, whatsapp: true }): IntakeItemIn => ({
  company: `Testsalon ${n}`, location: "Paramaribo-Noord", service_fit: "booking",
  fit_reason: "Afspraken lopen nu alleen via DM; geen online agenda zichtbaar.",
  source_url: `https://voorbeeld.example/bedrijf/${n}`, source_checked_on: "2026-12-10", contact,
});

let repo: MemoryRepo;
let hash: string;
beforeEach(async () => {
  repo = new MemoryRepo();
  const t = newIntakeToken();
  hash = t.hash;
  await repo.createIntakeKey({ hash: t.hash, prefix: t.prefix, label: "Test" });
});

test("nieuwe sleutel: juiste vorm, alleen hash bewaard, prefix zonder geheim deel", async () => {
  const t = newIntakeToken();
  expect(t.token).toMatch(INTAKE_TOKEN_RE);
  expect(t.hash).toBe(hashIntakeToken(t.token));
  expect(t.hash).toMatch(/^[0-9a-f]{64}$/);
  expect(t.prefix).toBe(t.token.slice(0, 10));
  const keys = await repo.listIntakeKeys();
  expect(JSON.stringify(keys)).not.toContain(hash);
});

test("contract: strikt, beperkte batch, absolute http(s)-bron en minstens één contact", () => {
  expect(IntakeRequest.safeParse({ prospects: [item(1)] }).success).toBe(true);
  expect(IntakeRequest.safeParse({ prospects: [] }).success).toBe(false);
  expect(IntakeRequest.safeParse({ prospects: Array.from({ length: 11 }, (_, i) => item(i)) }).success).toBe(false);
  expect(IntakeRequest.safeParse({ prospects: [item(1)], workspace_id: "x" }).success).toBe(false);
  for (const bad of ["/relatief", "ftp://voorbeeld.example/x", "javascript:alert(1)", "https://localhost/x"])
    expect(IntakeRequest.safeParse({ prospects: [{ ...item(1), source_url: bad }] }).success, bad).toBe(false);
  expect(IntakeRequest.safeParse({ prospects: [{ ...item(1), contact: {} }] }).success).toBe(false);
  expect(IntakeRequest.safeParse({ prospects: [{ ...item(1), service_fit: "app" }] }).success).toBe(false);
  const r = IntakeRequest.safeParse({ prospects: [{ ...item(1), contact: { email: "geen-mail" } }] });
  expect(r.success).toBe(false);
  const issues = intakeIssues(r.error!);
  expect(issues[0]).toMatchObject({ index: 0 });
  expect(JSON.stringify(issues)).not.toContain("geen-mail");
});

test("intake: onbekende of ingetrokken sleutel → unauthorized", async () => {
  expect(repo.intakeByHash(hashIntakeToken("bpi_" + "A".repeat(43)), [item(1)], now)).toBe("unauthorized");
  const [k] = await repo.listIntakeKeys();
  await repo.revokeIntakeKey(k.id);
  expect(repo.intakeByHash(hash, [item(1)], now)).toBe("unauthorized");
});

test("intake: fase Nieuw, bron en aanleiding bewaard; replay geeft dubbel en raakt niets", async () => {
  const r1 = repo.intakeByHash(hash, [item(1), item(2, { email: "info@salon2.example" })], now);
  expect(r1).toEqual({ dag: "2026-12-11", ontvangen: 2, nieuw: 2, dubbel: 0, limiet: 0, resterend_vandaag: 8 });
  const [c1, c2] = await repo.list("contacts");
  expect(c1).toMatchObject({ origin: "intake", phone_e164: "+5975550101", whatsapp_ok: true, source_url: "https://voorbeeld.example/bedrijf/1", source_checked_on: "2026-12-10", source_channel: "whatsapp" });
  expect(c2).toMatchObject({ email: "info@salon2.example", whatsapp_ok: null, source_channel: "mail" });
  const deals = await repo.list("deals");
  expect(deals.every((d) => d.stage === "nieuw" && d.next_action === "Kanaal en aanpak kiezen")).toBe(true);
  await repo.update("deals", deals[0].id, { stage: "gesprek" });
  const before = structuredClone(repo.store);
  const r2 = repo.intakeByHash(hash, [item(1), { ...item(9), company: "TESTSALON 2 " }], now);
  expect(r2).toMatchObject({ nieuw: 0, dubbel: 2, limiet: 0 });
  expect(repo.store.contacts).toEqual(before.contacts);
  expect(repo.store.deals).toEqual(before.deals);
});

test("intake: max tien per kalenderdag Paramaribo; volgende dag weer ruimte", () => {
  expect(repo.intakeByHash(hash, [1, 2, 3, 4, 5, 6, 7].map((n) => item(n)), now)).toMatchObject({ nieuw: 7, resterend_vandaag: 3 });
  expect(repo.intakeByHash(hash, [8, 9, 10, 11, 12].map((n) => item(n)), now)).toMatchObject({ nieuw: 3, limiet: 2, resterend_vandaag: 0 });
  expect(repo.intakeByHash(hash, [13].map((n) => item(n)), new Date("2026-12-12T02:59:00Z"))).toMatchObject({ dag: "2026-12-11", limiet: 1 });
  expect(repo.intakeByHash(hash, [13].map((n) => item(n)), new Date("2026-12-12T03:00:00Z"))).toMatchObject({ dag: "2026-12-12", nieuw: 1 });
});

test("pipeline-data levert contactkanalen, bron en gekozen aanpak voor de kaart", async () => {
  repo.intakeByHash(hash, [item(1, { email: "info@salon1.example", instagram: "@Test.Salon" })], now);
  const [d] = (await getDashboardData(repo)).deals;
  expect(d).toMatchObject({ contact_email: "info@salon1.example", contact_instagram: "test.salon", contact_phone_e164: null, contact_source_url: "https://voorbeeld.example/bedrijf/1", contact_origin: "intake", outreach_channel: null });
});
