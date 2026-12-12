import "server-only";
import readXlsxFile from "read-excel-file/universal-single-thread";
import { parseProspectSheet, PROSPECT_SHEET, type Cell, type ParsedProspects } from "@/lib/prospects";
import { parseSystemSheet, SYSTEM_SHEET, type ParsedSystems } from "@/lib/system-prospects";

export const MAX_PROSPECT_FILE = 1_000_000;
type Sheet = { sheet: string; data: Cell[][] };
export type ProspectsResult = (ParsedProspects & { sheet: string }) | { error: string };
export type SystemsResult = (ParsedSystems & { sheet: string }) | null;

async function readSheets(file: Blob | ArrayBuffer): Promise<Sheet[] | { error: string }> {
  const size = file instanceof Blob ? file.size : file.byteLength;
  if (!size) return { error: "Kies een Excel-bestand (.xlsx)." };
  if (size > MAX_PROSPECT_FILE) return { error: "Gebruik een Excel-bestand van maximaal 1 MB." };
  try {
    return (await readXlsxFile(file)) as Sheet[];
  } catch {
    return { error: "Dit is geen geldig Excel-bestand (.xlsx)." };
  }
}

/** Tabblad "Prospects" (of anders het eerste tabblad met de juiste kolommen). */
function pickProspects(sheets: Sheet[]): ProspectsResult {
  const ordered = [...sheets.filter((s) => s.sheet === PROSPECT_SHEET), ...sheets.filter((s) => s.sheet !== PROSPECT_SHEET)];
  let firstError = "";
  for (const s of ordered) {
    const parsed = parseProspectSheet(s.data);
    if (!("error" in parsed)) return { ...parsed, sheet: s.sheet };
    if (s.sheet === PROSPECT_SHEET || !firstError) firstError = parsed.error;
  }
  return { error: firstError || "Het bestand bevat geen tabbladen." };
}

/** Tabblad "Salons met boekingssysteem" (of een ander tabblad met de kolommen Salon en Systeem). Optioneel. */
function pickSystems(sheets: Sheet[]): SystemsResult {
  const ordered = [...sheets.filter((s) => s.sheet === SYSTEM_SHEET), ...sheets.filter((s) => s.sheet !== SYSTEM_SHEET)];
  for (const s of ordered) {
    const parsed = parseSystemSheet(s.data);
    if (!("error" in parsed)) return { ...parsed, sheet: s.sheet };
  }
  return null;
}

/** Leest beide tabbladen in één keer. Het bestand moet minstens één van de twee bevatten. */
export async function readProspectWorkbook(file: Blob | ArrayBuffer): Promise<{ prospects: ProspectsResult; systems: SystemsResult } | { error: string }> {
  const sheets = await readSheets(file);
  if ("error" in sheets) return sheets;
  const prospects = pickProspects(sheets);
  const systems = pickSystems(sheets);
  if ("error" in prospects && !systems) return { error: prospects.error };
  return { prospects, systems };
}

/** Alleen het prospect-tabblad (bestaand gedrag). */
export async function readProspectFile(file: Blob | ArrayBuffer): Promise<ProspectsResult> {
  const sheets = await readSheets(file);
  return "error" in sheets ? sheets : pickProspects(sheets);
}
