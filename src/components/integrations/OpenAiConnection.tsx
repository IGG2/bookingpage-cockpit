"use client";

import { useState, useTransition } from "react";
import { testOpenAiAction } from "@/data/openai-actions";

export function OpenAiConnection({ enabled }: { enabled: boolean }) {
  const [result, setResult] = useState<Awaited<ReturnType<typeof testOpenAiAction>> | null>(null);
  const [pending, start] = useTransition();

  return (
    <section className="card space-y-2" data-testid="koppeling-openai">
      <div className="flex items-center justify-between gap-2">
        <span className="font-medium">OpenAI</span>
        <span className={`pill ${result?.ok ? "bg-ok! text-white!" : ""}`}>
          {result?.ok ? "Verbonden" : enabled ? "Gereed voor test" : "Uitgeschakeld"}
        </span>
      </div>
      <p className="text-sm text-muted">Maak bewerkbare WhatsApp- en e-mailconcepten voor prospects.</p>
      {enabled && (
        <button type="button" className="btn-ghost" disabled={pending}
          onClick={() => start(async () => setResult(await testOpenAiAction()))}>
          {pending ? "Verbinding testen…" : "Test OpenAI-verbinding"}
        </button>
      )}
      {result && (
        <p role="status" className="text-xs">
          {result.ok ? "De verbinding geeft antwoord op een testverzoek." : result.error}
        </p>
      )}
    </section>
  );
}
