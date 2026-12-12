import { websiteKey } from "./intake";
import type { Cell } from "./prospects";
import type { Contact, ServiceType } from "./types";

/** Tabblad met salons die al een boekingssysteem gebruiken (Fresha, Setmore, Goldie, …). */
export const SYSTEM_SHEET = "Salons met boekingssysteem";
export const SYSTEM_LIMIT = 1000;

/** Eén geldige rij, klaar voor de import-RPC. Geen telefoonnummer: deze salons komen uit openbare profielen. */
export type SystemRow = {
  row: number;
  name: string;
  location: string | null;
  industry: string | null;
  system_name: string;
  note: string;
  pitch: string | null;
  source_url: string | null;
  /** Verwijzing naar een bestaande prospect (ID-vorm: twee letters + cijfers) uit de kolom Opmerking. */
  source_ref: string | null;
  service: ServiceType;
};
export type SystemInvalid = { row: number; name: string | null; reason: string };
export type ParsedSystems = { rows: SystemRow[]; invalid: SystemInvalid[] };

const H = {
  name: "Salon", city: "Plaats", address: "Wijk / adres", type: "Type", system: "Systeem", evidence: "Bewijs",
  rating: "Fresha-rating", reviews: "Reviews", link: "Link / bron", usd: "Totaal p/m USD (schatting)",
  srd: "Totaal p/m SRD (schatting)", pitch: "Pitch-hoek", remark: "Opmerking",
} as const;
const REQUIRED = [H.name, H.system] as const;

const clean = (v: Cell, max: number): string | null => {
  if (v == null || v instanceof Date) return null;
  const s = String(v).replace(/\s+/g, " ").trim();
  return s && s !== "—" && s !== "-" ? s.slice(0, max) : null;
};
const num = (v: Cell): number | null => {
  if (typeof v === "number" && Number.isFinite(v)) return v;
  const s = clean(v, 40);
  if (!s) return null;
  const n = Number(s.replace(",", "."));
  return Number.isFinite(n) ? n : null;
};
const nl = (n: number, digits = 0) => n.toLocaleString("nl-NL", { minimumFractionDigits: digits, maximumFractionDigits: digits });
const URL_RE = /^https?:\/\/[a-z0-9.-]+\.[a-z]{2,}(:[0-9]{1,5})?([/?#][^\s]*)?$/i;

/** Korte, vaste uitleg per platform (officiële tarieven, peildatum december 2026). */
export const SYSTEM_INFO: Record<string, string> = {
  fresha: "Fresha: vanaf $19,95/mnd (solo) of $14,95 per medewerker, in USD met buitenlandse creditcard, plus 20% (min. $6) op nieuwe marktplaatsklanten. Online aanbetalen werkt in SR vrijwel zeker niet.",
  setmore: "Setmore: gratis tot 4 gebruikers, Pro ca. $5–12 per gebruiker/mnd. Verkoop op eigen merk, WhatsApp en lokale betaling, niet op prijs.",
  goldie: "Goldie: Starter gratis, Pro $19,99 en Pro Plus $39,99 per maand in USD. Verkoop op eigen merk, WhatsApp en lokale betaling.",
  booksy: "Booksy: $29,99/mnd plus $20 per extra medewerker, in USD. Geen SR-salons op Booksy gevonden.",
};
export function systemInfo(name: string | null | undefined): string | null {
  const s = (name ?? "").toLowerCase();
  const key = Object.keys(SYSTEM_INFO).find((k) => s.includes(k));
  return key ? SYSTEM_INFO[key] : s ? "Systeem nog onbekend: vraag hoe klanten nu boeken en wat het per maand kost." : null;
}

/** Notitie per salon: welk systeem, hoe zeker, hoe groot, wat het kost en welke pitch. Max. 1000 tekens. */
export function systemNote(p: {
  system: string; evidence: string | null; rating: number | null; reviews: number | null;
  usd: number | null; srd: number | null; pitch: string | null; remark: string | null; sourceText: string | null;
}): string {
  const parts = [`${p.system}${p.evidence ? ` — ${p.evidence.charAt(0).toLowerCase()}${p.evidence.slice(1)}` : ""}.`];
  if (p.rating != null || p.reviews != null) {
    parts.push(`Fresha-score ${p.rating != null ? nl(p.rating, 1) : "–"} uit ${p.reviews != null ? nl(p.reviews) : "0"} reviews.`);
  } else if (/fresha-profiel/i.test(p.evidence ?? "")) parts.push("Nog geen Fresha-reviews.");
  if (p.usd) parts.push(`Geschatte platformkosten ca. $${nl(p.usd)}${p.srd ? ` (≈ SRD ${nl(p.srd)})` : ""} per maand.`);
  if (p.pitch) parts.push(`Pitch-hoek: ${p.pitch}.`);
  if (p.remark) parts.push(`Opmerking: ${p.remark}.`);
  if (p.sourceText) parts.push(`Bron: ${p.sourceText}.`);
  return parts.join(" ").replace(/\.\./g, ".").slice(0, 1000);
}

/** Zoekt de kopregel (Salon/Systeem) en zet alle rijen eronder om. */
export function parseSystemSheet(data: Cell[][]): ParsedSystems | { error: string } {
  const headerIdx = data.slice(0, 30).findIndex((r) => REQUIRED.every((h) => r?.some((c) => clean(c, 80) === h)));
  if (headerIdx < 0) return { error: `Geen tabblad met de kolommen ${REQUIRED.join(", ")} gevonden.` };
  const header = data[headerIdx].map((c) => clean(c, 80));
  const at = (r: Cell[], h: string) => (header.indexOf(h) >= 0 ? r[header.indexOf(h)] : null);
  const body = data.slice(headerIdx + 1);
  if (body.filter((r) => r?.some((c) => clean(c, 1))).length > SYSTEM_LIMIT) return { error: `Maximaal ${SYSTEM_LIMIT} rijen per import.` };

  const rows: SystemRow[] = [];
  const invalid: SystemInvalid[] = [];
  const seen = new Map<string, number>();
  body.forEach((r, i) => {
    if (!r || !r.some((c) => clean(c, 1))) return;
    const rowNr = headerIdx + i + 2;
    const name = clean(at(r, H.name), 120);
    const bad = (reason: string) => invalid.push({ row: rowNr, name, reason });
    if (!name) return bad("Naam ontbreekt");
    const system = clean(at(r, H.system), 60);
    if (!system) return bad("Systeem ontbreekt");
    const key = name.toLowerCase();
    if (seen.has(key)) return bad(`Zelfde salon als rij ${seen.get(key)}`);
    seen.set(key, rowNr);

    const link = clean(at(r, H.link), 2000);
    const source_url = link && URL_RE.test(link) ? link : null;
    const city = clean(at(r, H.city), 80);
    const address = clean(at(r, H.address), 120);
    const remark = clean(at(r, H.remark), 300);
    const pitch = clean(at(r, H.pitch), 200);
    rows.push({
      row: rowNr, name, system_name: system, pitch, source_url,
      location: [city, address && address.toLowerCase() !== "onbekend" ? address : null].filter(Boolean).join(", ").slice(0, 200) || null,
      industry: clean(at(r, H.type), 80)?.replace(/^onbekend$/i, "") || null,
      source_ref: remark?.match(/\b[A-Z]{2}\d{3,4}\b/)?.[0] ?? null,
      service: pitch?.toLowerCase().startsWith("upsell website") ? "website" : "booking",
      note: systemNote({
        system, evidence: clean(at(r, H.evidence), 80), rating: num(at(r, H.rating)), reviews: num(at(r, H.reviews)),
        usd: num(at(r, H.usd)), srd: num(at(r, H.srd)), pitch, remark, sourceText: link && !source_url ? link.replace(/^\(|\)$/g, "") : null,
      }),
    });
  });
  return { rows, invalid };
}

type C = Pick<Contact, "id" | "name" | "source_id" | "source_url" | "website">;
export type SystemPreview = {
  new: SystemRow[];
  existing: (SystemRow & { contact_id: string; contact_name: string; match: "id" | "link" | "naam" })[];
  invalid: SystemInvalid[];
};

/** Zelfde volgorde als de RPC: eerst bron-ID (BPxxx), dan profiellink, dan naam. */
export function matchSystemContact(r: Pick<SystemRow, "name" | "source_ref" | "source_url">, contacts: C[]) {
  const ref = r.source_ref?.toUpperCase();
  const byId = ref ? contacts.find((c) => c.source_id?.toUpperCase() === ref) : undefined;
  if (byId) return { hit: byId, match: "id" as const };
  const k = websiteKey(r.source_url);
  const byLink = k ? contacts.find((c) => websiteKey(c.source_url) === k || websiteKey(c.website) === k) : undefined;
  if (byLink) return { hit: byLink, match: "link" as const };
  const n = r.name.trim().toLowerCase();
  const byName = contacts.find((c) => c.name.trim().toLowerCase() === n);
  return byName ? { hit: byName, match: "naam" as const } : null;
}

export function classifySystems(parsed: ParsedSystems, contacts: C[]): SystemPreview {
  const out: SystemPreview = { new: [], existing: [], invalid: parsed.invalid };
  for (const r of parsed.rows) {
    const m = matchSystemContact(r, contacts);
    if (m) out.existing.push({ ...r, contact_id: m.hit.id, contact_name: m.hit.name, match: m.match });
    else out.new.push(r);
  }
  return out;
}
