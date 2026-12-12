"use client";
import { useRef, useState, useTransition } from "react";
import { importProspectsAction, importSystemProspectsAction, previewProspectsAction } from "@/data/actions";
import { STAGE_LABELS } from "@/lib/types";

type Preview = Extract<Awaited<ReturnType<typeof previewProspectsAction>>, { systems: unknown }>;
type ImportResult = { inserted?: number; existing?: number; invalid?: number; error?: string };
const plural = (n: number, one: string, more: string) => `${n} ${n === 1 ? one : more}`;

/**
 * Excel-import met voorvertoning (nieuw / bestaand / ongeldig) voor twee tabbladen:
 * "Prospects" en "Salons met boekingssysteem". Pas na bevestigen per tabblad wordt er iets opgeslagen.
 */
export function ProspectImport() {
  const [pending, start] = useTransition();
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<Preview | null>(null);
  const [feedback, setFeedback] = useState<{ text: string; error?: boolean }>();
  const input = useRef<HTMLInputElement>(null);
  const body = (f: File) => { const fd = new FormData(); fd.set("file", f); return fd; };

  async function load(f: File) {
    const r = await previewProspectsAction(body(f));
    if ("error" in r || !("systems" in r)) { setFeedback({ text: ("error" in r && r.error) || "Voorvertonen lukte niet.", error: true }); return false; }
    setFile(f);
    setPreview(r as Preview);
    return true;
  }

  function check() {
    const f = input.current?.files?.[0];
    if (!f) return setFeedback({ text: "Kies eerst een Excel-bestand (.xlsx).", error: true });
    setFeedback(undefined);
    setPreview(null);
    start(async () => {
      try { await load(f); } catch { setFeedback({ text: "Voorvertonen lukte niet. Probeer het opnieuw.", error: true }); }
    });
  }

  function confirm(kind: "prospects" | "systems") {
    if (!file) return;
    start(async () => {
      try {
        const r: ImportResult = kind === "prospects" ? await importProspectsAction(body(file)) : await importSystemProspectsAction(body(file));
        if (r.inserted === undefined) return setFeedback({ text: r.error || "Importeren is mislukt; er is niets opgeslagen.", error: true });
        const what = kind === "prospects" ? "nieuw toegevoegd" : "salons met systeem toegevoegd";
        const kept = kind === "prospects" ? "stonden al in Cockpit en zijn niet overschreven" : "stonden al in Cockpit; alleen ontbrekende systeemgegevens zijn aangevuld";
        setFeedback({ text: `${r.inserted} ${what}. ${r.existing} ${kept}.${r.invalid ? ` ${plural(r.invalid, "ongeldige rij", "ongeldige rijen")} overgeslagen.` : ""}` });
        // Opnieuw voorvertonen: het andere tabblad kan nu bestaande contacten herkennen.
        const other = kind === "prospects" ? preview?.systems : preview?.prospects;
        if (other && other.new.length) await load(file);
        else {
          setPreview(null);
          setFile(null);
          if (input.current) input.current.value = "";
        }
      } catch {
        setFeedback({ text: "Importeren is mislukt; er is niets opgeslagen. Probeer het opnieuw.", error: true });
      }
    });
  }

  const p = preview?.prospects;
  const s = preview?.systems;
  return (
    <details className="card text-sm" data-testid="prospect-import">
      <summary className="cursor-pointer font-medium text-navy">Prospects importeren (Excel)</summary>
      <div className="mt-3 space-y-3">
        <p className="text-muted">
          Gebruik het tabblad “Prospects” en, als het er is, “Salons met boekingssysteem”. Contacten met hetzelfde WhatsApp-nummer of ID worden
          herkend en niet overschreven: fase, volgende actie en datum blijven zoals in Cockpit.
        </p>
        <div className="flex flex-wrap items-end gap-2">
          <label className="min-w-0">Excel-bestand (.xlsx)
            <input ref={input} name="file" type="file" className="input mt-1 block max-w-full" disabled={pending}
              accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" onChange={() => { setPreview(null); setFeedback(undefined); }} />
          </label>
          <button type="button" className="btn-ghost" onClick={check} disabled={pending}>{pending && !preview ? "Bezig…" : "Voorvertonen"}</button>
        </div>

        {p && (
          <div className="space-y-2 border-t border-line pt-3" data-testid="import-voorvertoning">
            <p>
              Tabblad “{p.sheet}”:{" "}
              <strong data-testid="aantal-nieuw">{p.new.length} nieuw</strong> ·{" "}
              <strong data-testid="aantal-bestaand">{p.existing.length} bestaand</strong> ·{" "}
              <strong data-testid="aantal-ongeldig" className={p.invalid.length ? "text-danger" : ""}>{p.invalid.length} ongeldig</strong>
            </p>
            {p.new.length > 0 && (
              <details open={p.new.length <= 10}><summary className="cursor-pointer">Nieuw</summary>
                <ul className="mt-1 max-h-48 overflow-auto text-xs" data-testid="lijst-nieuw">
                  {p.new.map((r) => <li key={r.row}>{r.name} · {STAGE_LABELS[r.stage]}{r.priority && ` · prio ${r.priority}`}</li>)}
                </ul>
              </details>
            )}
            {p.existing.length > 0 && (
              <details><summary className="cursor-pointer">Bestaand (blijft zoals in Cockpit)</summary>
                <ul className="mt-1 max-h-48 overflow-auto text-xs" data-testid="lijst-bestaand">
                  {p.existing.map((r) => <li key={r.row}>{r.name} → {r.contact_name} (zelfde {r.match})</li>)}
                </ul>
              </details>
            )}
            {p.invalid.length > 0 && (
              <details open><summary className="cursor-pointer">Ongeldig (wordt overgeslagen)</summary>
                <ul className="mt-1 max-h-48 overflow-auto text-xs text-danger" data-testid="lijst-ongeldig">
                  {p.invalid.map((r) => <li key={r.row}>Rij {r.row}{r.source_id && ` · ${r.source_id}`}{r.name && ` · ${r.name}`}: {r.reason}</li>)}
                </ul>
              </details>
            )}
            {p.new.length > 0
              ? <button type="button" className="btn-primary" onClick={() => confirm("prospects")} disabled={pending}>{pending ? "Bezig met importeren…" : `${p.new.length} prospect${p.new.length === 1 ? "" : "s"} importeren`}</button>
              : <p className="text-muted">Niets nieuws om te importeren.</p>}
          </div>
        )}

        {s && (
          <div className="space-y-2 border-t border-line pt-3" data-testid="systeem-voorvertoning">
            <p>
              Tabblad “{s.sheet}” (heeft al een systeem):{" "}
              <strong data-testid="systeem-aantal-nieuw">{s.new.length} nieuw</strong> ·{" "}
              <strong data-testid="systeem-aantal-bestaand">{s.existing.length} bestaand</strong> ·{" "}
              <strong data-testid="systeem-aantal-ongeldig" className={s.invalid.length ? "text-danger" : ""}>{s.invalid.length} ongeldig</strong>
            </p>
            <p className="text-xs text-muted">Nieuwe salons komen in Prospects en onder het tabje “Heeft een systeem”, met het systeem en een toelichting als notitie. Bestaande contacten krijgen alleen ontbrekende systeemgegevens.</p>
            {s.new.length > 0 && (
              <details open={s.new.length <= 10}><summary className="cursor-pointer">Nieuw</summary>
                <ul className="mt-1 max-h-48 overflow-auto text-xs" data-testid="systeem-lijst-nieuw">
                  {s.new.map((r) => <li key={r.row} title={r.note}>{r.name} · {r.system_name}</li>)}
                </ul>
              </details>
            )}
            {s.existing.length > 0 && (
              <details><summary className="cursor-pointer">Bestaand (systeem wordt aangevuld)</summary>
                <ul className="mt-1 max-h-48 overflow-auto text-xs" data-testid="systeem-lijst-bestaand">
                  {s.existing.map((r) => <li key={r.row}>{r.name} → {r.contact_name} (zelfde {r.match}) · {r.system_name}</li>)}
                </ul>
              </details>
            )}
            {s.invalid.length > 0 && (
              <details open><summary className="cursor-pointer">Ongeldig (wordt overgeslagen)</summary>
                <ul className="mt-1 max-h-48 overflow-auto text-xs text-danger" data-testid="systeem-lijst-ongeldig">
                  {s.invalid.map((r) => <li key={r.row}>Rij {r.row}{r.name && ` · ${r.name}`}: {r.reason}</li>)}
                </ul>
              </details>
            )}
            {s.new.length + s.existing.length > 0
              ? <button type="button" className="btn-primary" onClick={() => confirm("systems")} disabled={pending}>
                  {pending ? "Bezig met importeren…" : `${plural(s.new.length + s.existing.length, "salon", "salons")} met systeem verwerken`}
                </button>
              : <p className="text-muted">Niets om te verwerken.</p>}
          </div>
        )}
        {feedback && <p role={feedback.error ? "alert" : "status"} className={feedback.error ? "text-danger" : "text-navy"}>{feedback.text}</p>}
      </div>
    </details>
  );
}
