"use client";
import { useState, useTransition } from "react";
import { saveProjectBuildAction } from "@/data/actions";
import { ProjectBuildInput } from "@/lib/project-build";

const fields = [
  ["build_brief", "Bouwopdracht"],
  ["build_session_url", "Claude-sessie"],
  ["build_pr_url", "GitHub-pull request"],
  ["build_preview_url", "Vercel-preview"],
  ["build_evidence", "Testbewijs"],
] as const;

export function ProjectBuildPanel({ id, values, brief }: {
  id: string; values: Partial<Record<(typeof fields)[number][0], string | null>>; brief: string;
}) {
  const [pending, start] = useTransition();
  const [status, setStatus] = useState("");
  const [copied, setCopied] = useState(false);
  const [showBrief, setShowBrief] = useState(false);
  return (
    <details className="space-y-2">
      <summary className="cursor-pointer text-xs text-accent">Bouwopdracht en tests</summary>
      <form className="space-y-2" action={fd => start(async () => {
        const strings = Object.fromEntries(fields.map(([key]) => [key, String(fd.get(key) ?? "")]));
        setStatus("");
        setCopied(false);
        const parsed = ProjectBuildInput.safeParse(strings);
        if (!parsed.success) {
          setStatus(parsed.error.issues.map(issue => fields.find(([key]) => key === issue.path[0])?.[1] ?? "Bouwgegevens").join(", ") + ": controleer de invoer.");
          return;
        }
        try { await saveProjectBuildAction(id, strings); setStatus("Bouwgegevens opgeslagen."); }
        catch { setStatus("Opslaan is mislukt. Controleer of de bouwpreview een eigen hostnaam heeft."); }
      })}>
        {fields.map(([key, label]) => (
          <label key={key} className="block text-xs text-muted">{label}
            {key === "build_brief" || key === "build_evidence"
              ? <textarea name={key} rows={3} className="input" maxLength={2400} defaultValue={values[key] ?? ""}/>
              : <input name={key} type="url" className="input" maxLength={800} defaultValue={values[key] ?? ""}/>}
          </label>
        ))}
        <button className="btn-primary" disabled={pending}>Bewaar bouwgegevens</button>
        <p role="status" className="text-xs">{status}</p>
      </form>
      <details onToggle={event => setShowBrief(event.currentTarget.open)}>
        <summary className="cursor-pointer text-xs text-muted">Opdracht voor Claude of Codex</summary>
        {showBrief && <>
          <textarea aria-label="Kopieerbare bouwopdracht" className="input text-xs" readOnly value={brief} rows={5}/>
          <button type="button" className="btn-ghost" onClick={async () => {
            try { await navigator.clipboard.writeText(brief); setCopied(true); }
            catch { setCopied(false); }
          }}>{copied ? "Gekopieerd" : "Kopieer opdracht"}</button>
        </>}
      </details>
    </details>
  );
}
