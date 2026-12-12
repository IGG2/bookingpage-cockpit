import { expect, test } from "vitest";
import { classifyProspects, excelDay, parseProspectSheet, serviceFor, type Cell, type ParsedProspects } from "@/lib/prospects";
import { contact } from "../fixtures";

const H = ["ID", "Status", "Prospect", "Prioriteit", "Branche", "WhatsApp", "Detailfase", "Laatste status / bewijs",
  "Volgende actie", "Opvolgen op", "Locatie", "Beste dienst", "Aanhaakpunt / pitch-hoek"];
const r = (p: Partial<Record<(typeof H)[number], Cell>>) => H.map((h) => p[h] ?? null);
const sheet = (...rows: Cell[][]): Cell[][] => [["Fictieve lijst"], [], H, ...rows];
const ok = (x: ReturnType<typeof parseProspectSheet>) => { if ("error" in x) throw new Error(x.error); return x; };

test("zet rijen om en mapt status → fase, prioriteit, dienst en datum", () => {
  const p = ok(parseProspectSheet(sheet(
    r({ ID: "FX001", Status: "Benaderd", Prospect: " Studio  Aurora ", Prioriteit: "a", WhatsApp: "+597 555 0101",
      "Opvolgen op": new Date(Date.UTC(2026, 11, 9)), "Beste dienst": "Bookingpage + basis website", "Volgende actie": "Feedback vragen" }),
    r({ ID: "FX002", Status: "Nog te benaderen", Prospect: "Kapsalon", WhatsApp: "555 0102" }),
    r({ ID: "FX003", Status: "Afgewezen", Prospect: "Spa", WhatsApp: "+597 555 0103", Prioriteit: "X", "Beste dienst": "—" }),
  )));
  expect(p.invalid).toEqual([]);
  expect(p.rows.map((x) => [x.row, x.name, x.stage, x.priority, x.phone_e164, x.service, x.next_action_date])).toEqual([
    [4, "Studio Aurora", "benaderd", "A", "+5975550101", "booking", "2026-12-09"],
    [5, "Kapsalon", "prospect", null, "+5975550102", null, null],
    [6, "Spa", "verloren", "X", "+5975550103", null, null],
  ]);
});

test("ongeldige rijen krijgen een reden met Excel-rijnummer; dubbelen in het bestand vallen af", () => {
  const p = ok(parseProspectSheet(sheet(
    r({ ID: "FX001", Status: "Benaderd", Prospect: "A", WhatsApp: "+597 555 0101" }),
    r({ ID: "FX002", Status: "Benaderd", Prospect: "B" }),
    r({ ID: "FX003", Status: "Benaderd", Prospect: "C", WhatsApp: "+597 123" }),
    r({ ID: "FX004", Status: "Misschien", Prospect: "D", WhatsApp: "+597 555 0104" }),
    r({ ID: "FX005", Status: "Benaderd", Prospect: "E", WhatsApp: "597-555-0101" }),
    r({ ID: "fx001", Status: "Benaderd", Prospect: "F", WhatsApp: "+597 555 0106" }),
    r({ ID: "FX007", Status: "Benaderd", WhatsApp: "+597 555 0107" }),
    r({ ID: "FX008", Status: "Benaderd", Prospect: "H", WhatsApp: "+597 555 0108", "Opvolgen op": "31-02-2026" }),
    r({ ID: "FX009", Status: "Benaderd", Prospect: "I", WhatsApp: "+597 555 0109", Prioriteit: "Z" }),
    [null, "", "   "],
  )));
  expect(p.rows.map((x) => x.source_id)).toEqual(["FX001"]);
  expect(p.invalid.map((x) => [x.row, x.reason])).toEqual([
    [5, "WhatsApp-nummer ontbreekt"], [6, "Ongeldig WhatsApp-nummer"], [7, "Onbekende status “Misschien”"],
    [8, "Zelfde nummer als rij 4"], [9, "Zelfde ID als rij 4"], [10, "Naam ontbreekt"], [11, "Ongeldige opvolgdatum"],
    [12, "Onbekende prioriteit “Z”"],
  ]);
});

test("zonder kopregel een duidelijke fout; te veel rijen geweigerd", () => {
  expect(parseProspectSheet([["#", "Salon", "Plaats"], [1, "X", "Paramaribo"]])).toEqual({ error: expect.stringMatching(/kolommen Prospect, WhatsApp, Status/) });
  const many = Array.from({ length: 1001 }, (_, i) => r({ Status: "Benaderd", Prospect: `S${i}`, WhatsApp: `+597 555 ${String(i).padStart(4, "0")}` }));
  expect(parseProspectSheet(sheet(...many))).toEqual({ error: "Maximaal 1000 rijen per import." });
});

test("excelDay: Date, serienummer en tekst als kalenderdag", () => {
  expect(excelDay(new Date(Date.UTC(2026, 11, 9)))).toBe("2026-12-09");
  expect(excelDay(46365)).toBe("2026-12-09");
  expect(excelDay("9-12-2026")).toBe("2026-12-09");
  expect(excelDay("2026-12-09")).toBe("2026-12-09");
  expect(excelDay("volgende week")).toBe("ongeldig");
  expect(excelDay(null)).toBeNull();
});

test("serviceFor: alleen eenduidige diensten", () => {
  expect([serviceFor("Bookingpage (koppeling aan site)"), serviceFor("Webshop"), serviceFor("Basis website (upsell)"), serviceFor(null), serviceFor("Weet niet")])
    .toEqual(["booking", "webshop", "website", null, null]);
});

test("classificatie: bestaand op nummer (ook ander formaat of oud contact zonder e164), anders op ID", () => {
  const parsed = ok(parseProspectSheet(sheet(
    r({ ID: "FX001", Status: "Benaderd", Prospect: "A", WhatsApp: "+597 555 0101" }),
    r({ ID: "FX002", Status: "Benaderd", Prospect: "B", WhatsApp: "+597 555 0102" }),
    r({ ID: "FX003", Status: "Benaderd", Prospect: "C", WhatsApp: "+597 555 0103" }),
    r({ ID: "FX004", Status: "Benaderd", Prospect: "D", WhatsApp: "+597 555 0104" }),
  ))) as ParsedProspects;
  const p = classifyProspects(parsed, [
    contact({ id: "c1", name: "A in Cockpit", phone_e164: "+5975550101" }),
    contact({ id: "c2", name: "B handmatig", phone: "555-0102", phone_e164: null }),
    contact({ id: "c3", name: "C nieuw nummer", phone_e164: "+5975550999", source_id: "fx003" }),
  ]);
  expect(p.existing.map((x) => [x.source_id, x.contact_id, x.match])).toEqual([["FX001", "c1", "nummer"], ["FX002", "c2", "nummer"], ["FX003", "c3", "id"]]);
  expect(p.new.map((x) => x.source_id)).toEqual(["FX004"]);
});
