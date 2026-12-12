import { readFileSync } from "node:fs";
import { expect, test } from "vitest";
import { intakeHealth, runSignals } from "@/lib/intake-status";
import { ALLOWED_SOURCES, ROTATION, rotationFor } from "@/lib/prospect-rotation";
import type { IntakeRun } from "@/lib/types";

const run = (p: Partial<IntakeRun> = {}): IntakeRun => ({
  id: "r1", at: "2026-12-14T11:05:00Z", dag: "2026-12-14", ontvangen: 0, nieuw: 0, dubbel: 0, limiet: 0, overgeslagen: 6,
  focus_bron: null, focus_wijk: null, focus_branche: null, bronproblemen: [], met_verslag: true, ...p,
});
const at = (hhmm: string) => new Date(`2026-12-14T${String(Number(hhmm.slice(0, 2)) + 3).padStart(2, "0")}:${hhmm.slice(3)}:00Z`); // Paramaribo = UTC−3

test("run met nul nieuwe prospects telt als gedraaid", () => {
  expect(intakeHealth([run()], true, at("10:00"))).toMatchObject({ kind: "ok", run: { nieuw: 0 } });
});

test("uitblijvende run: vóór 09.00 gepland, daarna gesignaleerd; zonder sleutel apart gemeld", () => {
  const gisteren = run({ id: "r0", at: "2026-12-13T11:05:00Z", dag: "2026-12-13", nieuw: 3, ontvangen: 3 });
  expect(intakeHealth([gisteren], true, at("08:30"))).toMatchObject({ kind: "gepland", last: { id: "r0" } });
  expect(intakeHealth([gisteren], true, at("09:00"))).toMatchObject({ kind: "uitgebleven", last: { id: "r0" } });
  expect(intakeHealth([], false, at("10:00"))).toEqual({ kind: "geen_sleutel", last: null });
});

test("een vroege intake verbergt een uitblijvende taak van 08.00 uur niet", () => {
  const vroeg = run({ id: "vroeg", at: at("07:07").toISOString() });
  expect(intakeHealth([vroeg], true, at("08:30"))).toMatchObject({ kind: "gepland", last: { id: "vroeg" } });
  expect(intakeHealth([vroeg], true, at("09:00"))).toMatchObject({ kind: "uitgebleven", last: { id: "vroeg" } });
  expect(intakeHealth([vroeg, run()], true, at("09:00"))).toMatchObject({ kind: "ok", run: { id: "r1" } });
});

test("een ingetrokken sleutel wordt zichtbaar na een geslaagde intake van vandaag", () => {
  expect(intakeHealth([run()], false, at("10:00"))).toMatchObject({ kind: "geen_sleutel", last: { id: "r1" } });
});

test("een aanlevering zonder verslag telt niet als de geplande intake", () => {
  const zonderVerslag = run({ id: "los", at: at("08:20").toISOString(), met_verslag: false });
  expect(intakeHealth([zonderVerslag], true, at("09:00"))).toMatchObject({ kind: "uitgebleven", last: { id: "los" } });
  expect(intakeHealth([zonderVerslag, run()], true, at("09:00"))).toMatchObject({ kind: "ok", run: { id: "r1" } });
});

test("signalen: bronproblemen, daglimiet en run zonder verslag", () => {
  expect(runSignals(run({ bronproblemen: [{ bron: "gids.example", reden: "niet_bereikbaar" }], limiet: 2, met_verslag: false })))
    .toEqual(["1 bronprobleem", "2 boven de daglimiet", "zonder verslag"]);
  expect(runSignals(run())).toEqual([]);
});

test("wisselschema: elke weekdag een andere combinatie; alle bronnen gebruikt; maandag 14-12-2026 = maandagrij", () => {
  expect(rotationFor("2026-12-14").dag).toBe("maandag");
  expect(rotationFor("2026-12-20").dag).toBe("zondag");
  expect(new Set(ROTATION.map((r) => r.branche)).size).toBe(7);
  expect(new Set(ROTATION.flatMap((r) => r.wijken)).size).toBe(21);
  for (const s of ALLOWED_SOURCES) expect(ROTATION.some((r) => r.bron === s) || s === "Openbare Surinaamse bedrijvengidsen").toBe(true);
});

test("handleiding van de geplande taak bevat hetzelfde wisselschema", () => {
  const doc = readFileSync("docs/claude-schedule-prospecting.md", "utf8");
  for (const r of ROTATION) {
    const line = doc.split("\n").find((l) => l.toLowerCase().includes(`| ${r.dag} |`));
    expect(line, r.dag).toBeDefined();
    for (const part of [r.bron, r.branche, ...r.wijken]) expect(line, `${r.dag}: ${part}`).toContain(part);
  }
  for (const s of ALLOWED_SOURCES) expect(doc).toContain(s);
});
