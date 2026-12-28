"use client";

import { useId, useRef, useState, useTransition } from "react";
import { formatInTimeZone } from "date-fns-tz";
import { addCustomerNoteAction } from "@/data/actions";
import { CUSTOMER_NOTE_MAX_LENGTH } from "@/lib/customer-notes";
import { TZ } from "@/lib/today";
import type { Note } from "@/lib/types";

export function CustomerNotesPanel({ dealId, notes, hidden }: { dealId: string; notes: Note[]; hidden: boolean }) {
  const headingId = useId();
  const fieldId = useId();
  const requestId = useRef<string | null>(null);
  const [body, setBody] = useState("");
  const [result, setResult] = useState<{ ok: boolean; message: string } | null>(null);
  const [pending, start] = useTransition();

  function save() {
    if (pending || !body.trim()) return;
    const id = requestId.current ?? crypto.randomUUID();
    requestId.current = id;
    setResult(null);
    start(async () => {
      try {
        const result = await addCustomerNoteAction({ id, dealId, body });
        if (!result.ok) {
          setResult({ ok: false, message: result.error });
          return;
        }
        requestId.current = null;
        setBody("");
        setResult({ ok: true, message: "Notitie opgeslagen." });
      } catch {
        setResult({ ok: false, message: "De notitie kon niet worden opgeslagen. Probeer het opnieuw." });
      }
    });
  }

  return (
    <section hidden={hidden} aria-labelledby={headingId} className="space-y-4">
      <h2 id={headingId} className="font-semibold">Klantnotities</h2>
      <form action={save} className="space-y-2">
        <label htmlFor={fieldId} className="block font-medium">Nieuwe notitie</label>
        <textarea id={fieldId} name="body" className="input w-full resize-y"
          rows={4} maxLength={CUSTOMER_NOTE_MAX_LENGTH} required disabled={pending} value={body}
          onChange={event => {
            requestId.current = null;
            setBody(event.target.value);
            setResult(null);
          }}
        />
        <button type="submit" disabled={pending || !body.trim()} className="btn-primary">
          {pending ? "Opslaan…" : "Notitie opslaan"}
        </button>
        {result && <p role={result.ok ? "status" : "alert"} className={result.ok ? "text-muted" : "text-danger"}>
          {result.message}
        </p>}
      </form>
      {notes.length === 0 ? <p className="text-muted">Nog geen notities bij deze klant.</p> : (
        <ul className="divide-y divide-line rounded-xl bg-bg px-3">
          {notes.map(note => (
            <li key={note.id} className="space-y-1 py-3">
              <time dateTime={note.created_at} className="text-xs text-muted">
                {formatInTimeZone(note.created_at, TZ, "dd-MM-yyyy HH:mm")}
              </time>
              <p className="whitespace-pre-wrap break-words">{note.body}</p>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
