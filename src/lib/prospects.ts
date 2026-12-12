import { normalizePhone } from "./phone";
import type { Contact, DealStage, ServiceType } from "./types";

export const PROSPECT_SHEET = "Prospects";
export const PROSPECT_LIMIT = 1000;
export const PROSPECT_PRIORITIES = ["A", "B", "C", "D", "X"] as const;
export type ProspectPriority = (typeof PROSPECT_PRIORITIES)[number];

/** Bronstatus in de Excel → pipelinefase in Cockpit. */
export const STATUS_TO_STAGE: Record<string, DealStage> = {
  "benaderd": "benaderd",
  "nog te benaderen": "prospect",
  "afgewezen": "verloren",
};

/** Eén geldige rij, klaar voor de import-RPC. */
export type ProspectRow = {
  row: number;
  source_id: string | null;
  name: string;
  phone: string;
  phone_e164: string;
  industry: string | null;
  location: string | null;
  priority: ProspectPriority | null;
  pitch: string | null;
  source_status: string;
  source_phase: string | null;
  source_note: string | null;
  stage: DealStage;
  service: ServiceType | null;
  next_action: string | null;
  next_action_date: string | null;
};
export type InvalidRow = { row: number; source_id: string | null; name: string | null; reason: string };
export type ParsedProspects = { rows: ProspectRow[]; invalid: InvalidRow[] };
export type Cell = string | number | boolean | Date | null | undefined;

const HEADERS = {
  id: "ID", status: "Status", name: "Prospect", priority: "Prioriteit", industry: "Branche", phone: "WhatsApp",
  phase: "Detailfase", note: "Laatste status / bewijs", action: "Volgende actie", date: "Opvolgen op",
  location: "Locatie", service: "Beste dienst", pitch: "Aanhaakpunt / pitch-hoek",
} as const;
const REQUIRED = [HEADERS.name, HEADERS.phone, HEADERS.status] as const;

const clean = (v: Cell, max: number): string | null => {
  if (v == null || v instanceof Date) return null;
  const s = String(v).replace(/\s+/g, " ").trim();
  return s && s !== "—" && s !== "-" ? s.slice(0, max) : null;
};

/** Excel-datum (Date op UTC-middernacht, serienummer of tekst) → 'JJJJ-MM-DD' als kalenderdag. */
export function excelDay(v: Cell): string | null | "ongeldig" {
  if (v == null || v === "") return null;
  if (v instanceof Date) return isNaN(v.getTime()) ? "ongeldig" : v.toISOString().slice(0, 10);
  if (typeof v === "number") {
    if (v < 1 || v > 2958465) return "ongeldig";
    return new Date(Math.round((v - 25569) * 86400000)).toISOString().slice(0, 10);
  }
  const s = String(v).trim();
  let m = s.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (m) return validDay(+m[1], +m[2], +m[3]);
  m = s.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})$/);
  if (m) return validDay(+m[3], +m[2], +m[1]);
  return "ongeldig";
}
const validDay = (y: number, mo: number, d: number) => {
  const dt = new Date(Date.UTC(y, mo - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === mo - 1 && dt.getUTCDate() === d ? dt.toISOString().slice(0, 10) : "ongeldig";
};

export function serviceFor(v: string | null): ServiceType | null {
  const s = (v ?? "").toLowerCase();
  if (s.startsWith("bookingpage")) return "booking";
  if (s.startsWith("webshop")) return "webshop";
  if (s.startsWith("basis website")) return "website";
  return null;
}

/** Zoekt de kopregel (ID/Prospect/WhatsApp/Status) en zet alle rijen eronder om. */
export function parseProspectSheet(data: Cell[][]): ParsedProspects | { error: string } {
  const headerIdx = data.slice(0, 30).findIndex((r) => REQUIRED.every((h) => r?.some((c) => clean(c, 80) === h)));
  if (headerIdx < 0) return { error: `Geen tabblad met de kolommen ${REQUIRED.join(", ")} gevonden.` };
  const header = data[headerIdx].map((c) => clean(c, 80));
  const col = (h: string) => header.indexOf(h);
  const at = (r: Cell[], h: string) => (col(h) >= 0 ? r[col(h)] : null);

  const rows: ProspectRow[] = [];
  const invalid: InvalidRow[] = [];
  const seenPhone = new Map<string, number>();
  const seenId = new Map<string, number>();
  const body = data.slice(headerIdx + 1);
  if (body.filter((r) => r?.some((c) => clean(c, 1))).length > PROSPECT_LIMIT) return { error: `Maximaal ${PROSPECT_LIMIT} rijen per import.` };

  body.forEach((r, i) => {
    if (!r || !r.some((c) => clean(c, 1))) return;
    const rowNr = headerIdx + i + 2; // 1-based Excel-rijnummer
    const source_id = clean(at(r, HEADERS.id), 40);
    const name = clean(at(r, HEADERS.name), 120);
    const bad = (reason: string) => invalid.push({ row: rowNr, source_id, name, reason });
    if (!name) return bad("Naam ontbreekt");
    const phone = clean(at(r, HEADERS.phone), 40);
    const phone_e164 = normalizePhone(phone);
    if (!phone) return bad("WhatsApp-nummer ontbreekt");
    if (!phone_e164) return bad("Ongeldig WhatsApp-nummer");
    const source_status = clean(at(r, HEADERS.status), 40);
    const stage = STATUS_TO_STAGE[(source_status ?? "").toLowerCase()];
    if (!stage) return bad(source_status ? `Onbekende status “${source_status}”` : "Status ontbreekt");
    const date = excelDay(at(r, HEADERS.date));
    if (date === "ongeldig") return bad("Ongeldige opvolgdatum");
    const prio = clean(at(r, HEADERS.priority), 2)?.toUpperCase() ?? null;
    if (prio && !PROSPECT_PRIORITIES.includes(prio as ProspectPriority)) return bad(`Onbekende prioriteit “${prio}”`);
    if (seenPhone.has(phone_e164)) return bad(`Zelfde nummer als rij ${seenPhone.get(phone_e164)}`);
    if (source_id && seenId.has(source_id.toUpperCase())) return bad(`Zelfde ID als rij ${seenId.get(source_id.toUpperCase())}`);
    seenPhone.set(phone_e164, rowNr);
    if (source_id) seenId.set(source_id.toUpperCase(), rowNr);
    rows.push({
      row: rowNr, source_id, name, phone, phone_e164,
      industry: clean(at(r, HEADERS.industry), 80), location: clean(at(r, HEADERS.location), 200),
      priority: prio as ProspectPriority | null, pitch: clean(at(r, HEADERS.pitch), 500),
      source_status: source_status!, source_phase: clean(at(r, HEADERS.phase), 80), source_note: clean(at(r, HEADERS.note), 1000),
      stage, service: serviceFor(clean(at(r, HEADERS.service), 80)),
      next_action: clean(at(r, HEADERS.action), 200), next_action_date: date,
    });
  });
  return { rows, invalid };
}

export type ProspectPreview = {
  new: ProspectRow[];
  existing: (ProspectRow & { contact_id: string; contact_name: string; match: "nummer" | "id" })[];
  invalid: InvalidRow[];
};

/** Vergelijkt met de contacten in de werkruimte: eerst op nummer, dan op bron-ID. */
export function classifyProspects(parsed: ParsedProspects, contacts: Pick<Contact, "id" | "name" | "phone" | "phone_e164" | "source_id">[]): ProspectPreview {
  const byPhone = new Map<string, (typeof contacts)[number]>();
  const byId = new Map<string, (typeof contacts)[number]>();
  for (const c of contacts) {
    const p = c.phone_e164 ?? normalizePhone(c.phone);
    if (p && !byPhone.has(p)) byPhone.set(p, c);
    if (c.source_id) byId.set(c.source_id.toUpperCase(), c);
  }
  const out: ProspectPreview = { new: [], existing: [], invalid: parsed.invalid };
  for (const r of parsed.rows) {
    const phoneHit = byPhone.get(r.phone_e164);
    const idHit = r.source_id ? byId.get(r.source_id.toUpperCase()) : undefined;
    const hit = phoneHit ?? idHit;
    if (hit) out.existing.push({ ...r, contact_id: hit.id, contact_name: hit.name, match: phoneHit ? "nummer" : "id" });
    else out.new.push(r);
  }
  return out;
}
