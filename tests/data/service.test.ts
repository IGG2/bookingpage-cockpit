import { beforeEach, expect, test } from "vitest";
import { MemoryRepo } from "@/data/memory-repo";
import { getDashboardData, logTouchpoint, moveDeal, quickAddLead } from "@/data/service";

let repo: MemoryRepo;
const now = new Date("2026-12-11T15:00:00Z");
beforeEach(() => { repo = new MemoryRepo(); });

test("quickAddLead maakt contact + deal met eerste stap vandaag", async () => {
  const { dealId } = await quickAddLead(repo, { name: "Salon Glow", channel: "whatsapp" }, now);
  const [c] = await repo.list("contacts");
  const [d] = await repo.list("deals");
  expect(c).toMatchObject({ name: "Salon Glow", source_channel: "whatsapp" });
  expect(d).toMatchObject({ id: dealId, contact_id: c.id, stage: "nieuw", next_action: "Eerste bericht sturen", next_action_date: "2026-12-11" });
});

test("uitgaand contact in fase nieuw → benaderd, met nieuwe actiedatum", async () => {
  await quickAddLead(repo, { name: "Nails by Joy", channel: "instagram" }, now);
  const [c] = await repo.list("contacts");
  await logTouchpoint(repo, { contactId: c.id, channel: "instagram", direction: "uit", nextActionDate: "2026-12-14" }, now);
  const [d] = await repo.list("deals");
  expect(d.stage).toBe("benaderd");
  expect(d.next_action_date).toBe("2026-12-14");
  expect(await repo.list("touchpoints")).toHaveLength(1);
});

test("inkomend contact verandert fase niet", async () => {
  await quickAddLead(repo, { name: "Coach Ray", channel: "whatsapp" }, now);
  const [c] = await repo.list("contacts");
  await logTouchpoint(repo, { contactId: c.id, channel: "whatsapp", direction: "in" }, now);
  expect((await repo.list("deals"))[0].stage).toBe("nieuw");
});

test("deal naar gewonnen maakt één project in intake", async () => {
  const { dealId } = await quickAddLead(repo, { name: "Barber Kev", channel: "whatsapp" }, now);
  await moveDeal(repo, dealId, "gewonnen");
  await moveDeal(repo, dealId, "gewonnen");
  const projects = await repo.list("projects");
  expect(projects).toHaveLength(1);
  expect(projects[0]).toMatchObject({ deal_id: dealId, name: "Barber Kev", stage: "intake" });
});

test("dashboarddata geeft contactnaam en laatste uitgaand contact", async () => {
  await quickAddLead(repo, { name: "Salon Glow", channel: "whatsapp" }, now);
  const [c] = await repo.list("contacts");
  await logTouchpoint(repo, { contactId: c.id, channel: "whatsapp", direction: "uit" }, new Date("2026-12-07T15:00:00Z"));
  const data = await getDashboardData(repo);
  expect(data.deals[0]).toMatchObject({ contact_name: "Salon Glow", last_touch_at: "2026-12-07T15:00:00.000Z" });
  expect(data.touchpointCount).toBe(1);
});

test("fase-automatiek: eerste uitgaande bericht Prospects → Benaderd; reactie op Benaderd → Gesprek", async () => {
  const c = await repo.insert("contacts", { name: "Fictieve Prospect" });
  const d = await repo.insert("deals", { contact_id: c.id, stage: "prospect" });
  await logTouchpoint(repo, { contactId: c.id, channel: "mail", direction: "uit" }, now);
  expect((await repo.list("deals")).find((x) => x.id === d.id)!.stage).toBe("benaderd");
  await logTouchpoint(repo, { contactId: c.id, channel: "mail", direction: "in" }, now);
  expect((await repo.list("deals")).find((x) => x.id === d.id)!.stage).toBe("gesprek");
});

test("dashboarddata: wachtstatus, kanaal van benadering, segment en geld per deal", async () => {
  const c = await repo.insert("contacts", { name: "Fictieve Spa", booking_system: "heeft", booking_system_name: "eigen app" });
  const d = await repo.insert("deals", { contact_id: c.id, stage: "benaderd", value_cents: 100000 });
  await repo.insert("touchpoints", { contact_id: c.id, channel: "instagram", direction: "uit", at: "2026-12-08T15:00:00Z" });
  await repo.insert("payments", { deal_id: d.id, amount_cents: 25000, currency: "SRD", type: "aanbetaling", status: "ontvangen", date: "2026-12-09" });
  const [x] = (await getDashboardData(repo, new Date("2026-12-11T15:00:00Z"))).deals;
  expect(x).toMatchObject({ contact_last_out_channel: "instagram", contact_booking_system: "heeft", contact_booking_system_name: "eigen app" });
  expect(x.wait).toMatchObject({ days: 3, level: "te_laat", channel: "instagram" });
  expect(x.money).toMatchObject({ deposit: { cents: 25000 }, outstanding: { cents: 75000 }, pct: 25 });
});

test("stage_changed_at: gezet bij aanmaken, vernieuwd alleen bij faseovergang", async () => {
  const c = await repo.insert("contacts", { name: "Fictief Fase" });
  const d = await repo.insert("deals", { contact_id: c.id, stage: "prospect", created_at: "2026-11-01T12:00:00Z" });
  expect(d.stage_changed_at).toBe("2026-11-01T12:00:00Z");
  await repo.update("deals", d.id, { next_action: "x" });
  expect((await repo.list("deals"))[0].stage_changed_at).toBe("2026-11-01T12:00:00Z");
  await repo.update("deals", d.id, { stage: "benaderd" });
  expect((await repo.list("deals"))[0].stage_changed_at > "2026-12-01").toBe(true);
});

test("ingangsdatum: aanmaken in Nieuw/Prospects is exact, direct in latere fase is een benadering; faseovergang maakt exact", async () => {
  const c = await repo.insert("contacts", { name: "Fictief Benadering" });
  const a = await repo.insert("deals", { contact_id: c.id, stage: "prospect" });
  const b = await repo.insert("deals", { contact_id: c.id, stage: "benaderd" });
  expect([a.stage_since_estimated, b.stage_since_estimated]).toEqual([false, true]);
  await repo.update("deals", b.id, { stage: "gesprek" });
  expect((await repo.list("deals")).find((x) => x.id === b.id)!.stage_since_estimated).toBe(false);
});
