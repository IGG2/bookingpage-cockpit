"use client";
import { useState, useTransition } from "react";
import { createProjectAction, updateProjectAction } from "@/data/actions";
import { PROJECT_STAGE_LABELS, PROJECT_STAGES, SERVICE_LABELS, SERVICE_TYPES, type Project, type ProjectStage, type ServiceType } from "@/lib/types";

export function StageSelect({ id, name, stage }: { id: string; name: string; stage: ProjectStage }) {
  const [, start] = useTransition();
  return (
    <select aria-label={`Fase van ${name}`} defaultValue={stage} className="input py-1"
      onChange={(e) => start(() => updateProjectAction(id, { stage: e.target.value as ProjectStage }))}>
      {PROJECT_STAGES.map((s) => <option key={s} value={s}>{PROJECT_STAGE_LABELS[s]}</option>)}
    </select>
  );
}

const MSG = "Controleer de velden: GitHub als eigenaar/naam, URL met https://.";

const fields = (fd: FormData) => {
  const s = (k: string) => String(fd.get(k) ?? "").trim();
  return { name: s("name"), type: (s("type") || null) as ServiceType | null, deadline: s("deadline") || null,
    intake_materials: s("intake_materials"), github_repo: s("github_repo"), vercel_project: s("vercel_project"), live_url: s("live_url") };
};

function Fields({ p }: { p?: Project }) {
  return (
    <>
      <label className="block text-sm">Projectnaam<input name="name" required defaultValue={p?.name} className="input mt-1" /></label>
      <div className="grid grid-cols-2 gap-2">
        <select name="type" aria-label="Type" defaultValue={p?.type ?? ""} className="input"><option value="">Type…</option>{SERVICE_TYPES.map((s) => <option key={s} value={s}>{SERVICE_LABELS[s]}</option>)}</select>
        <input name="deadline" type="date" aria-label="Deadline" defaultValue={p?.deadline ?? ""} className="input" />
      </div>
      <label className="block text-sm">Nog nodig van de klant<textarea name="intake_materials" rows={2} maxLength={1000} defaultValue={p?.intake_materials ?? ""} className="input mt-1" /></label>
      <input name="github_repo" aria-label="GitHub-repo" placeholder="GitHub-repo (eigenaar/naam)" defaultValue={p?.github_repo ?? ""} className="input" />
      <input name="vercel_project" aria-label="Vercel-project" placeholder="Vercel project-ID of naam" defaultValue={p?.vercel_project ?? ""} className="input" />
      <input name="live_url" aria-label="Live-URL" placeholder="https://…" defaultValue={p?.live_url ?? ""} className="input" />
    </>
  );
}

export function AddProject() {
  const [open, setOpen] = useState(false);
  const [error, setError] = useState("");
  const [pending, start] = useTransition();
  return (
    <>
      <button className="btn-primary" onClick={() => setOpen(true)}>Project toevoegen</button>
      {open && (
        <div className="fixed inset-0 z-30 bg-black/30 backdrop-blur-[3px] grid items-end md:place-items-center p-0 md:p-6" onClick={() => setOpen(false)}>
          <form onClick={(e) => e.stopPropagation()} className="card rounded-b-none rounded-t-[22px] md:rounded-[22px] shadow-[0_20px_60px_rgb(0_0_0/0.18)] w-full md:max-w-md space-y-3"
            action={(fd) => start(async () => {
              setError("");
              try { await createProjectAction(fields(fd)); setOpen(false); } catch { setError(MSG); }
            })}>
            <h2 className="font-semibold">Nieuw project</h2>
            <Fields />
            {error && <p className="text-sm text-danger">{error}</p>}
            <div className="flex gap-2 justify-end">
              <button type="button" className="btn-ghost" onClick={() => setOpen(false)}>Annuleren</button>
              <button className="btn-primary" disabled={pending}>Opslaan</button>
            </div>
          </form>
        </div>
      )}
    </>
  );
}

export function EditProject({ p }: { p: Project }) {
  const [open, setOpen] = useState(false);
  const [error, setError] = useState("");
  const [, start] = useTransition();
  return open ? (
    <form className="space-y-2 border-t border-line pt-2" action={(fd) => start(async () => {
      setError("");
      try { await updateProjectAction(p.id, fields(fd)); setOpen(false); } catch { setError(MSG); }
    })}>
      <Fields p={p} />
      {error && <p className="text-xs text-danger">{error}</p>}
      <button className="btn-primary w-full">Bewaren</button>
    </form>
  ) : <button className="text-xs text-accent hover:underline" onClick={() => setOpen(true)}>Bewerken</button>;
}
