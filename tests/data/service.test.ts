import { beforeEach, expect, test } from "vitest";
import { MemoryRepo } from "@/data/memory-repo";
import { ContactMomentError, getDashboardData, logContactMoment, moveDeal, quickAddLead } from "@/data/service";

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

const ref = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;

test("contactmoment: fase, bevestigde vervolgactie en datum samen voor de juiste deal; placeholdertekst verdwijnt", async () => {
  const c = await repo.insert("contacts", { name: "Fictieve Intake Salon" });
  const d = await repo.insert("deals", { contact_id: c.id, stage: "nieuw", next_action: "Kanaal en aanpak kiezen", next_action_date: "2026-12-11", outreach_channel: "whatsapp", outreach_note: "Vraag naar zaterdag" });
  const other = await repo.insert("deals", { contact_id: c.id, stage: "gesprek", next_action: "Demo inplannen", next_action_date: "2026-12-12" });
  const r = await logContactMoment(repo, { ref: ref(1), contactId: c.id, dealId: d.id, channel: "whatsapp", direction: "uit", stage: "benaderd", nextAction: "Reactie opvolgen", nextActionDate: "2026-12-14" }, now);
  expect(r).toEqual({ herhaald: false });
  const deals = await repo.list("deals");
  expect(deals.find((x) => x.id === d.id)).toMatchObject({ stage: "benaderd", next_action: "Reactie opvolgen", next_action_date: "2026-12-14", outreach_channel: "whatsapp", outreach_note: "Vraag naar zaterdag" });
  expect(deals.find((x) => x.id === other.id)).toMatchObject({ stage: "gesprek", next_action: "Demo inplannen", next_action_date: "2026-12-12" });
  expect(await repo.list("touchpoints")).toMatchObject([{ deal_id: d.id, client_ref: ref(1), direction: "uit" }]);
});

test("contactmoment: dubbele klik of retry met dezelfde ref levert één contactmoment op", async () => {
  const c = await repo.insert("contacts", { name: "Fictieve Barber" });
  const d = await repo.insert("deals", { contact_id: c.id, stage: "benaderd" });
  const input = { ref: ref(2), contactId: c.id, dealId: d.id, channel: "whatsapp" as const, direction: "in" as const, stage: "gesprek" as const, nextAction: "Demo inplannen", nextActionDate: "2026-12-12" };
  const results = await Promise.all([logContactMoment(repo, input, now), logContactMoment(repo, input, now)]);
  const retry = await logContactMoment(repo, { ...input, nextAction: "Iets anders" }, now);
  expect([...results, retry].filter((x) => !x.herhaald)).toHaveLength(1);
  expect(await repo.list("touchpoints")).toHaveLength(1);
  expect((await repo.list("deals"))[0]).toMatchObject({ stage: "gesprek", next_action: "Demo inplannen" });
});

test("contactmoment: zonder bevestigde vervolgactie of met een datum in het verleden wordt niets opgeslagen", async () => {
  const c = await repo.insert("contacts", { name: "Fictieve Spa" });
  const d = await repo.insert("deals", { contact_id: c.id, stage: "nieuw" });
  const base = { contactId: c.id, dealId: d.id, channel: "mail" as const, direction: "uit" as const, stage: "benaderd" as const };
  await expect(logContactMoment(repo, { ...base, ref: ref(3), nextAction: "", nextActionDate: "2026-12-14" }, now)).rejects.toThrow(ContactMomentError);
  await expect(logContactMoment(repo, { ...base, ref: ref(4), nextAction: "Opvolgen", nextActionDate: "2026-12-10" }, now)).rejects.toThrow(/vandaag of een latere datum/);
  await expect(logContactMoment(repo, { ...base, ref: ref(5) }, now)).rejects.toThrow(ContactMomentError);
  expect(await repo.list("touchpoints")).toHaveLength(0);
  expect((await repo.list("deals"))[0].stage).toBe("nieuw");
});

test("contactmoment zonder open deal: alleen het contactmoment, ook idempotent", async () => {
  const c = await repo.insert("contacts", { name: "Fictieve Bakkerij" });
  await logContactMoment(repo, { ref: ref(6), contactId: c.id, channel: "telefoon", direction: "in" }, now);
  await logContactMoment(repo, { ref: ref(6), contactId: c.id, channel: "telefoon", direction: "in" }, now);
  expect(await repo.list("touchpoints")).toHaveLength(1);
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
  await repo.insert("touchpoints", { contact_id: c.id, channel: "whatsapp", direction: "uit", at: "2026-12-07T15:00:00.000Z" });
  const data = await getDashboardData(repo);
  expect(data.deals[0]).toMatchObject({ contact_name: "Salon Glow", last_touch_at: "2026-12-07T15:00:00.000Z" });
  expect(data.touchpointCount).toBe(1);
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

test("wachtstatus en contactkanaal zijn deal-specifiek; contactniveau-afmelding blokkeert alle deals", async () => {
  const c=await repo.insert("contacts",{name:"Fictieve multi-deal"});
  const a=await repo.insert("deals",{contact_id:c.id,stage:"benaderd"});
  const b=await repo.insert("deals",{contact_id:c.id,stage:"gesprek"});
  await repo.insert("touchpoints",{contact_id:c.id,deal_id:a.id,channel:"instagram",direction:"uit",at:"2026-12-05T12:00:00Z"});
  await repo.insert("touchpoints",{contact_id:c.id,deal_id:b.id,channel:"mail",direction:"in",at:"2026-12-08T12:00:00Z"});
  let ds=(await getDashboardData(repo,now)).deals;
  expect(ds.find(d=>d.id===a.id)).toMatchObject({wait:{channel:"instagram",days:6},contact_last_out_channel:"instagram",replyPending:false});
  expect(ds.find(d=>d.id===b.id)).toMatchObject({wait:null,contact_last_out_channel:null,replyPending:true});
  await repo.insert("touchpoints",{contact_id:c.id,channel:"whatsapp",direction:"in",note:"WhatsApp-afmelding",at:"2026-12-09T12:00:00Z"});
  ds=(await getDashboardData(repo,now)).deals;
  expect(ds.every(d=>d.temperature==="stop"&&d.optOut&&d.wait===null)).toBe(true);
});
