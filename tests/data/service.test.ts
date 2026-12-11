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
