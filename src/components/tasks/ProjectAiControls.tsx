"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { reviewProjectAiAction, runProjectAiAction } from "@/data/project-ai-actions";
import { AI_PROVIDER_LABELS, type AiProvider } from "@/lib/project-ai";

export function ProjectAiStart({ taskId, providers, demo, placeholder }: {
  taskId: string; providers: AiProvider[]; demo: boolean; placeholder: string;
}) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [message, setMessage] = useState<string | null>(null);
  const [requestId, setRequestId] = useState<string | null>(null);

  return (
    <form className="card space-y-3" onSubmit={(event) => {
      event.preventDefault();
      const form = new FormData(event.currentTarget);
      const runId = requestId ?? crypto.randomUUID();
      setRequestId(runId);
      setMessage(null);
      start(async () => {
        const reply = await runProjectAiAction({
          taskId, runId, provider: form.get("provider"), brief: form.get("brief"), confirmed: form.get("confirmed") === "on",
        });
        setMessage(reply.error);
        router.refresh();
      });
    }}>
      <h2 className="text-base font-semibold text-navy">Start een uitvoering</h2>
      <label className="block text-sm">Uitvoerder
        <select name="provider" className="input mt-1" required>
          {providers.map(provider => <option key={provider} value={provider}>{AI_PROVIDER_LABELS[provider]}</option>)}
        </select>
      </label>
      <label className="block text-sm">Uit te voeren opdracht
        <textarea className="input mt-1" name="brief" rows={5} minLength={20} maxLength={4000} required placeholder={placeholder} />
      </label>
      <label className="flex items-start gap-2 text-sm">
        <input type="checkbox" name="confirmed" required className="mt-1" />
        {demo ? "Ik gebruik fictieve gegevens voor deze simulatie." : "Ik deel deze opdrachttekst met de gekozen AI. Laat klantgegevens en inloggegevens weg."}
      </label>
      <button className="btn-primary" disabled={pending}>{pending ? "Bezig met uitvoeren…" : "Opdracht starten"}</button>
      {message && <p role="alert" className="text-sm text-red-800">{message}</p>}
    </form>
  );
}

export function ProjectAiReview({ taskId, runId, canApprove }: { taskId: string; runId: string; canApprove: boolean }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [message, setMessage] = useState<string | null>(null);
  function review(approve: boolean) {
    setMessage(null);
    start(async () => {
      const reply = await reviewProjectAiAction({ taskId, runId, approve });
      setMessage(reply.error);
      router.refresh();
    });
  }
  return <div className="space-y-2">
    <div className="flex flex-wrap gap-2">
      {canApprove && <button type="button" className="btn-primary" disabled={pending} onClick={() => review(true)}>Goedkeuren en taak afronden</button>}
      <button type="button" className="btn-ghost" disabled={pending} onClick={() => review(false)}>Aanpassing vragen</button>
    </div>
    {message && <p role="alert" className="text-sm text-red-800">{message}</p>}
  </div>;
}
