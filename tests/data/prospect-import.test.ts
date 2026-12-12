import { readFileSync } from "node:fs";
import { beforeEach, expect, test } from "vitest";
import { MemoryRepo } from "@/data/memory-repo";
import { readProspectFile } from "@/data/prospect-file";
import { DuplicateContactError, findContactByPhone, importProspects, moveDeal, previewProspects, quickAddLead } from "@/data/service";
import type { ParsedProspects } from "@/lib/prospects";

const file = (name: string) => new Blob([readFileSync(`tests/fixtures/${name}`)]);
const parse = async (name: string) => {
  const p = await readProspectFile(file(name));
  if ("error" in p) throw new Error(p.error);
  return p;
};
let repo: MemoryRepo;
beforeEach(() => { repo = new MemoryRepo(); });

test("Excel: leest het tabblad Prospects, negeert het salons-tabblad en lege opgemaakte rijen", async () => {
  const p = await parse("prospects-fictief.xlsx");
  expect(p.sheet).toBe("Prospects");
  expect(p.rows.map((r) => r.source_id)).toEqual(["FX001", "FX002", "FX003", "FX004", "FX005"]);
  expect(p.invalid.map((r) => [r.source_id, r.reason])).toEqual([
    ["FX006", "WhatsApp-nummer ontbreekt"], ["FX007", "Ongeldig WhatsApp-nummer"], ["FX008", "Onbekende status “Misschien”"],
    ["FX009", "Zelfde nummer als rij 6"], ["FX010", "Naam ontbreekt"],
  ]);
  expect(p.rows[0]).toMatchObject({ stage: "benaderd", priority: "A", next_action: "Feedback op demo vragen", next_action_date: "2026-12-09", service: "booking", pitch: "Plaatst dagelijks nail art; boekt nu via DM." });
});

test("Excel: geen geldig bestand of te groot geeft een nette fout", async () => {
  expect(await readProspectFile(new Blob(["geen excel"]))).toEqual({ error: "Dit is geen geldig Excel-bestand (.xlsx)." });
  expect(await readProspectFile(new Blob([new Uint8Array(1_000_001)]))).toEqual({ error: "Gebruik een Excel-bestand van maximaal 1 MB." });
  expect(await readProspectFile(new Blob([]))).toEqual({ error: "Kies een Excel-bestand (.xlsx)." });
});

test("import: voorvertoning slaat niets op; import maakt contacten + deals", async () => {
  const p = await parse("prospects-fictief.xlsx");
  const preview = await previewProspects(repo, p);
  expect([preview.new.length, preview.existing.length, preview.invalid.length]).toEqual([5, 0, 5]);
  expect(await repo.list("contacts")).toEqual([]);

  expect(await importProspects(repo, p)).toEqual({ inserted: 5, existing: 0, invalid: 5 });
  const contacts = await repo.list("contacts");
  const deals = await repo.list("deals");
  expect(contacts.map((c) => [c.source_id, c.phone_e164, c.source_channel])).toContainEqual(["FX003", "+5975550103", "whatsapp"]);
  expect(deals.map((d) => d.stage).sort()).toEqual(["benaderd", "benaderd", "prospect", "prospect", "verloren"]);
});

test("herimport: geen dubbele contacten of deals, handmatige opvolging en status blijven, nieuwe leads erbij", async () => {
  await importProspects(repo, await parse("prospects-fictief.xlsx"));
  const aurora = (await repo.list("contacts")).find((c) => c.source_id === "FX001")!;
  const deal = (await repo.list("deals")).find((d) => d.contact_id === aurora.id)!;
  await moveDeal(repo, deal.id, "gesprek");
  await repo.update("deals", deal.id, { next_action: "Demo tonen", next_action_date: "2026-12-20" });

  const update = await parse("prospects-fictief-update.xlsx");
  const preview = await previewProspects(repo, update);
  expect(preview.new.map((r) => r.source_id)).toEqual(["FX011", "FX012"]);
  expect(preview.existing.map((r) => [r.source_id, r.match])).toEqual([["FX001", "nummer"], ["FX002", "nummer"], ["FX003", "nummer"], ["FX004", "nummer"], ["FX005", "id"]]);

  expect(await importProspects(repo, update)).toEqual({ inserted: 2, existing: 5, invalid: 0 });
  expect(await importProspects(repo, update)).toEqual({ inserted: 0, existing: 7, invalid: 0 });
  expect((await repo.list("contacts")).length).toBe(7);
  expect((await repo.list("deals")).length).toBe(7);
  const kept = (await repo.list("deals")).find((d) => d.id === deal.id)!;
  expect([kept.stage, kept.next_action, kept.next_action_date]).toEqual(["gesprek", "Demo tonen", "2026-12-20"]);
  // bestaande bronvelden niet overschreven, lege wel aangevuld
  const after = (await repo.list("contacts")).find((c) => c.id === aurora.id)!;
  expect([after.priority, after.pitch]).toEqual(["A", "Plaatst dagelijks nail art; boekt nu via DM."]);
});

test("import is atomair: een fout in één rij laat de werkruimte ongewijzigd", async () => {
  const p = await parse("prospects-fictief.xlsx");
  const broken: ParsedProspects = { ...p, rows: [...p.rows, { ...p.rows[0], source_id: "FX099", phone: "+597 555 0199", phone_e164: "+5975550999" }] };
  await expect(importProspects(repo, broken)).rejects.toThrow(/Ongeldig nummer/);
  expect(await repo.list("contacts")).toEqual([]);
  expect(await repo.list("deals")).toEqual([]);
});

test("handmatige lead met een bekend nummer (andere notatie) wordt herkend, niet dubbel aangemaakt", async () => {
  await importProspects(repo, await parse("prospects-fictief.xlsx"));
  expect((await findContactByPhone(repo, "0555-0102"))?.name).toBe("Kapsalon Morgenrood");
  await expect(quickAddLead(repo, { name: "Morgenrood", phone: "555 0102", channel: "whatsapp" })).rejects.toBeInstanceOf(DuplicateContactError);
  await quickAddLead(repo, { name: "Nieuwe Salon", phone: "+597 555 0177", channel: "whatsapp" });
  expect((await repo.list("contacts")).length).toBe(6);
});

test("won_at: gezet bij gewonnen en gewist bij teruggaan (MemoryRepo volgt de databasetrigger)", async () => {
  const { dealId } = await quickAddLead(repo, { name: "Winst", channel: "whatsapp" });
  await moveDeal(repo, dealId, "gewonnen");
  const won = (await repo.list("deals"))[0].won_at;
  expect(won).toMatch(/^\d{4}-/);
  await repo.update("deals", dealId, { next_action: "Intake" });
  expect((await repo.list("deals"))[0].won_at).toBe(won);
  await moveDeal(repo, dealId, "offerte");
  expect((await repo.list("deals"))[0].won_at).toBeNull();
});
