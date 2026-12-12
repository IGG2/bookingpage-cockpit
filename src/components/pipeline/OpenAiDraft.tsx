"use client";

import { useState, useTransition } from "react";
import { draftOutreachAction } from "@/data/openai-actions";

export function OpenAiDraft({ dealId, channel, onUse }: {
  dealId: string; channel: "whatsapp" | "mail"; onUse: (text: string) => void;
}) {
  const [result, setResult] = useState<Awaited<ReturnType<typeof draftOutreachAction>> | null>(null);
  const [pending, start] = useTransition();

  return (
    <div className="space-y-2 text-sm">
      <button type="button" className="btn-ghost" disabled={pending}
        onClick={() => start(async () => setResult(await draftOutreachAction({ dealId, channel })))}>
        {pending ? "Concept maken…" : "Concept maken met OpenAI"}
      </button>
      {result?.ok && (
        <div className="rounded-lg border border-line p-2 space-y-2">
          <p className="whitespace-pre-wrap">{result.text}</p>
          <button type="button" className="btn-ghost" onClick={() => { onUse(result.text); setResult(null); }}>
            Concept gebruiken
          </button>
        </div>
      )}
      {result && !result.ok && <p role="status">{result.error}</p>}
    </div>
  );
}
