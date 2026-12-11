"use client";
import { useRef, useState, useTransition } from "react";
import { importProspectsAction, previewProspectsAction } from "@/data/actions";
import { STAGE_LABELS } from "@/lib/types";

type Preview = Extract<Awaited<ReturnType<typeof previewProspectsAction>>, { sheet: string }>;

/** Excel-import met voorvertoning (nieuw / bestaand / ongeldig). Pas na bevestigen wordt er iets opgeslagen. */
export function ProspectImport() {
  const [pending, start] = useTransition();
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<Preview | null>(null);
  const [feedback, setFeedback] = useState<{ text: string; error?: boolean }>();
  const input = useRef<HTMLInputElement>(null);
  const body = (f: File) => { const fd = new FormData(); fd.set("file", f); return fd; };

  function check() {
    const f = input.current?.files?.[0];
    if (!f) return setFeedback({ text: "Kies eerst een Excel-bestand (.xlsx).", error: true });
    setFeedback(undefined);
    setPreview(null);
    start(async () => {
      try {
        const r = await previewProspectsAction(body(f));
        if (!("sheet" in r) || !r.sheet) return setFeedback({ text: ("error" in r && r.error) || "Voorvertonen lukte niet.", error: true });
        setFile(f);
        setPreview(r as Preview);
      } catch {
        setFeedback({ text: "Voorvertonen lukte niet. Probeer het opnieuw.", error: true });
      }
    });
  }

  function confirm() {
    if (!file) return;
    start(async () => {
      try {
        const r = await importProspectsAction(body(file));
        if (!("inserted" in r) || r.inserted === undefined) return setFeedback({ text: ("error" in r && r.error) || "Importeren is mislukt; er is niets opgeslagen.", error: true });
        setFeedback({ text: `${r.inserted} nieuw toegevoegd. ${r.existing} stonden al in Cockpit en zijn niet overschreven.${r.invalid ? ` ${r.invalid} ongeldige rij${r.invalid === 1 ? "" : "en"} overgeslagen.` : ""}` });
        setPreview(null);
        setFile(null);
        if (input.current) input.current.value = "";
      } catch {
        setFeedback({ text: "Importeren is mislukt; er is niets opgeslagen. Probeer het opnieuw.", error: true });
      }
    });
  }

  return (
    <details className="card text-sm" data-testid="prospect-import">
      <summary className="cursor-pointer font-medium text-navy">Prospects importeren (Excel)</summary>
      <div className="mt-3 space-y-3">
        <p className="text-muted">Gebruik het tabblad “Prospects”. Contacten met hetzelfde WhatsApp-nummer of ID worden herkend en niet overschreven: fase, volgende actie en datum blijven zoals in Cockpit.</p>
        <div className="flex flex-wrap items-end gap-2">
          <label className="min-w-0">Excel-bestand (.xlsx)
            <input ref={input} name="file" type="file" className="input mt-1 block max-w-full" disabled={pending}
              accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" onChange={() => { setPreview(null); setFeedback(undefined); }} />
          </label>
          <button type="button" className="btn-ghost" onClick={check} disabled={pending}>{pending && !preview ? "Bezig…" : "Voorvertonen"}</button>
        </div>

        {preview && (
          <div className="space-y-2 border-t border-line pt-3" data-testid="import-voorvertoning">
            <p>
              Tabblad “{preview.sheet}”:{" "}
              <strong data-testid="aantal-nieuw">{preview.new.length} nieuw</strong> ·{" "}
              <strong data-testid="aantal-bestaand">{preview.existing.length} bestaand</strong> ·{" "}
              <strong data-testid="aantal-ongeldig" className={preview.invalid.length ? "text-danger" : ""}>{preview.invalid.length} ongeldig</strong>
            </p>
            {preview.new.length > 0 && (
              <details open={preview.new.length <= 10}><summary className="cursor-pointer">Nieuw</summary>
                <ul className="mt-1 max-h-48 overflow-auto text-xs" data-testid="lijst-nieuw">
                  {preview.new.map((r) => <li key={r.row}>{r.name} · {STAGE_LABELS[r.stage]}{r.priority && ` · prio ${r.priority}`}</li>)}
                </ul>
              </details>
            )}
            {preview.existing.length > 0 && (
              <details><summary className="cursor-pointer">Bestaand (blijft zoals in Cockpit)</summary>
                <ul className="mt-1 max-h-48 overflow-auto text-xs" data-testid="lijst-bestaand">
                  {preview.existing.map((r) => <li key={r.row}>{r.name} → {r.contact_name} (zelfde {r.match})</li>)}
                </ul>
              </details>
            )}
            {preview.invalid.length > 0 && (
              <details open><summary className="cursor-pointer">Ongeldig (wordt overgeslagen)</summary>
                <ul className="mt-1 max-h-48 overflow-auto text-xs text-danger" data-testid="lijst-ongeldig">
                  {preview.invalid.map((r) => <li key={r.row}>Rij {r.row}{r.source_id && ` · ${r.source_id}`}{r.name && ` · ${r.name}`}: {r.reason}</li>)}
                </ul>
              </details>
            )}
            {preview.new.length > 0
              ? <button type="button" className="btn-primary" onClick={confirm} disabled={pending}>{pending ? "Bezig met importeren…" : `${preview.new.length} prospect${preview.new.length === 1 ? "" : "s"} importeren`}</button>
              : <p className="text-muted">Niets nieuws om te importeren.</p>}
          </div>
        )}
        {feedback && <p role={feedback.error ? "alert" : "status"} className={feedback.error ? "text-danger" : "text-navy"}>{feedback.text}</p>}
      </div>
    </details>
  );
}
