import { readFileSync } from "node:fs";
import { beforeEach, expect, test } from "vitest";
import { MemoryRepo } from "@/data/memory-repo";
import { readProspectWorkbook } from "@/data/prospect-file";
import { getDashboardData, importProspects, importSystemProspects, previewSystemProspects } from "@/data/service";
import { inTab, TAB_LABELS } from "@/lib/board";
import { systemInfo, systemNote } from "@/lib/system-prospects";

const file = (name: string) => new Blob([readFileSync(`tests/fixtures/${name}`)]);
const load = async () => {
  const wb = await readProspectWorkbook(file("prospects-fictief.xlsx"));
  if ("error" in wb || "error" in wb.prospects || !wb.systems) throw new Error("fixture");
  return { prospects: wb.prospects, systems: wb.systems };
};
let repo: MemoryRepo;
beforeEach(() => { repo = new MemoryRepo(); });

test("Excel: leest het tabblad Salons met boekingssysteem naast Prospects; notitie per salon", async () => {
  const { prospects, systems } = await load();
  expect(prospects.sheet).toBe("Prospects");
  expect(systems.sheet).toBe("Salons met boekingssysteem");
  expect(systems.rows.map((r) => [r.name, r.system_name, r.service, r.source_ref])).toEqual([
    ["Glanslab Fictief", "Fresha", "booking", null],
    ["Grote Salon Fictief", "Fresha", "website", null],
    ["Barbershop De Kam (2e profiel)", "Setmore", "booking", "FX003"],
    ["Kapsalon Morgenrood", "Goldie", "booking", null],
    ["Onbekend Boekhuis", "Onbekend (eigen boekingspagina)", "booking", null],
  ]);
  expect(systems.invalid.map((r) => [r.name, r.reason])).toEqual([
    ["Salon Zonder Systeem", "Systeem ontbreekt"], ["Glanslab Fictief", "Zelfde salon als rij 2"],
  ]);
  const [glans, groot, kam, morgen, onbekend] = systems.rows;
  expect(glans).toMatchObject({ location: "Paramaribo, Fictiefstraat 1", industry: "Nagels", source_url: "https://www.fresha.example/a/glanslab-fictief", pitch: "Overstap-kans (weinig Fresha-reviews)" });
  expect(glans.note).toBe("Fresha — bewezen (eigen Fresha-profiel). Fresha-score 4,8 uit 12 reviews. Geschatte platformkosten ca. $36 (≈ SRD 1.362) per maand. Pitch-hoek: Overstap-kans (weinig Fresha-reviews).");
  expect(groot.note).toContain("Fresha-score 4,9 uit 640 reviews. Geschatte platformkosten ca. $93 (≈ SRD 3.519) per maand. Pitch-hoek: Upsell website/merk (niet overstappen). Opmerking: Grootste fictieve account.");
  // Geen URL als bron: geen link, wel de bron in de notitie; "Onbekend" als adres valt weg.
  expect(kam).toMatchObject({ source_url: null, location: "Wanica" });
  expect(kam.note).toContain("Bron: WhatsApp auto-antwoord met Setmore-link.");
  expect(kam.note).not.toContain("platformkosten");
  expect(morgen.source_url).toBe("https://gids.example/plaatsen/kapsalon-morgenrood/");
  expect(onbekend).toMatchObject({ industry: null, location: "Paramaribo?" });
  for (const r of systems.rows) expect(r.note.length).toBeLessThanOrEqual(1000);
});

test("notitie en uitleg per systeem", () => {
  const bare = { rating: null, reviews: null, usd: null, srd: null, pitch: null, remark: null, sourceText: null };
  expect(systemNote({ ...bare, system: "Fresha", evidence: "Bewezen (eigen Fresha-profiel)" })).toBe("Fresha — bewezen (eigen Fresha-profiel). Nog geen Fresha-reviews.");
  // Alleen een gidslink: geen uitspraak over reviews.
  expect(systemNote({ ...bare, system: "Fresha (via website-link)", evidence: "Waarschijnlijk (gidslink)" })).toBe("Fresha (via website-link) — waarschijnlijk (gidslink).");
  expect(systemInfo("Fresha (via website-link)")).toMatch(/^Fresha: vanaf \$19,95/);
  expect(systemInfo("Setmore")).toMatch(/^Setmore: gratis tot 4 gebruikers/);
  expect(systemInfo("Goldie")).toMatch(/^Goldie:/);
  expect(systemInfo("Onbekend (eigen boekingspagina)")).toMatch(/^Systeem nog onbekend/);
  expect(systemInfo(null)).toBeNull();
});

test("import: eerst Prospects, dan salons; herkent bestaande op bron-ID en naam, vult alleen aan; tab Heeft een systeem", async () => {
  const { prospects, systems } = await load();
  await importProspects(repo, prospects);
  const preview = await previewSystemProspects(repo, systems);
  expect(preview.new.map((r) => r.name)).toEqual(["Glanslab Fictief", "Grote Salon Fictief", "Onbekend Boekhuis"]);
  expect(preview.existing.map((r) => [r.name, r.contact_name, r.match])).toEqual([
    ["Barbershop De Kam (2e profiel)", "Barbershop De Kam", "id"], ["Kapsalon Morgenrood", "Kapsalon Morgenrood", "naam"],
  ]);
  const before = (await repo.list("deals")).find((d) => d.contact_id === preview.existing[0].contact_id)!;

  expect(await importSystemProspects(repo, systems)).toEqual({ inserted: 3, existing: 2, invalid: 2 });
  const contacts = await repo.list("contacts");
  const kam = contacts.find((c) => c.name === "Barbershop De Kam")!;
  expect(kam).toMatchObject({ booking_system: "heeft", booking_system_name: "Setmore", phone: "555-0103" });
  expect(kam.booking_system_note).toContain("Setmore");
  // Fase en opvolging van de bestaande deal blijven zoals in Cockpit.
  expect((await repo.list("deals")).find((d) => d.id === before.id)).toMatchObject({ stage: before.stage, next_action: before.next_action });

  const glans = contacts.find((c) => c.name === "Glanslab Fictief")!;
  expect(glans).toMatchObject({ phone: null, booking_system: "heeft", booking_system_name: "Fresha", source_status: "Heeft systeem", source_url: "https://www.fresha.example/a/glanslab-fictief" });

  // Herimport: niets nieuws, geen dubbelen.
  expect(await importSystemProspects(repo, systems)).toEqual({ inserted: 0, existing: 5, invalid: 2 });
  expect((await repo.list("contacts")).length).toBe(contacts.length);

  const { deals } = await getDashboardData(repo);
  expect(TAB_LABELS.systeem).toBe("Heeft een systeem");
  const tab = deals.filter((d) => inTab({ ...d, outstanding_cents: d.money.outstanding.cents, received_cents: d.money.received.cents }, "systeem")).map((d) => d.contact_name).sort();
  expect(tab).toEqual(["Barbershop De Kam", "Glanslab Fictief", "Grote Salon Fictief", "Kapsalon Morgenrood", "Onbekend Boekhuis"]);
  const g = deals.find((d) => d.contact_name === "Grote Salon Fictief")!;
  expect(g).toMatchObject({ stage: "prospect", service: "website", contact_booking_system_name: "Fresha" });
  expect(g.contact_booking_system_note).toContain("Upsell website/merk");
});

test("tab Heeft een systeem toont geen gewonnen of verloren deals", () => {
  const d = (stage: "prospect" | "gewonnen" | "verloren") => ({ stage, wait: null, outstanding_cents: 0, received_cents: 0, contact_booking_system: "heeft" as const });
  expect([inTab(d("prospect"), "systeem"), inTab(d("gewonnen"), "systeem"), inTab(d("verloren"), "systeem")]).toEqual([true, false, false]);
  expect(inTab({ ...d("prospect"), contact_booking_system: null }, "systeem")).toBe(false);
});

test("Excel met alleen het salons-tabblad is geldig; zonder bruikbaar tabblad een nette fout", async () => {
  const only = await readProspectWorkbook(file("salons-fictief.xlsx"));
  if ("error" in only) throw new Error(only.error);
  expect("error" in only.prospects).toBe(true);
  expect(only.systems?.rows).toHaveLength(5);
  expect(await readProspectWorkbook(new Blob(["geen excel"]))).toEqual({ error: "Dit is geen geldig Excel-bestand (.xlsx)." });
});
