import "server-only";
import readXlsxFile from "read-excel-file/universal-single-thread";
import { parseProspectSheet, PROSPECT_SHEET, type Cell, type ParsedProspects } from "@/lib/prospects";

export const MAX_PROSPECT_FILE = 1_000_000;

/**
 * Leest het tabblad "Prospects" (of anders het eerste tabblad met de juiste kolommen).
 * Andere tabbladen, zoals "Salons met boekingssysteem", worden genegeerd.
 */
export async function readProspectFile(file: Blob | ArrayBuffer): Promise<(ParsedProspects & { sheet: string }) | { error: string }> {
  const size = file instanceof Blob ? file.size : file.byteLength;
  if (!size) return { error: "Kies een Excel-bestand (.xlsx)." };
  if (size > MAX_PROSPECT_FILE) return { error: "Gebruik een Excel-bestand van maximaal 1 MB." };
  let sheets: { sheet: string; data: Cell[][] }[];
  try {
    sheets = (await readXlsxFile(file)) as { sheet: string; data: Cell[][] }[];
  } catch {
    return { error: "Dit is geen geldig Excel-bestand (.xlsx)." };
  }
  const ordered = [...sheets.filter((s) => s.sheet === PROSPECT_SHEET), ...sheets.filter((s) => s.sheet !== PROSPECT_SHEET)];
  let firstError = "";
  for (const s of ordered) {
    const parsed = parseProspectSheet(s.data);
    if (!("error" in parsed)) return { ...parsed, sheet: s.sheet };
    if (s.sheet === PROSPECT_SHEET || !firstError) firstError = parsed.error;
  }
  return { error: firstError || "Het bestand bevat geen tabbladen." };
}
