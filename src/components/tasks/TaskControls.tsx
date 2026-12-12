"use client";

import { useEffect, useOptimistic, useRef, useState, useTransition, type FormEvent } from "react";
import { importTasksAction, saveTaskAction, updateTaskStatusAction } from "@/data/actions";
import {
  TASK_PRIORITIES, TASK_PRIORITY_LABELS, TASK_STATUSES, TASK_STATUS_LABELS, TASK_WORKSTREAMS, TASK_WORKSTREAM_LABELS,
  type Project, type Task, type TaskPriority, type TaskStatus, type TaskWorkstream,
} from "@/lib/types";

type ProjectOption = Pick<Project, "id" | "name">;

export function TaskEditor({ projects, task, projectId }: { projects: ProjectOption[]; task?: Task; projectId?: string }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" className={task ? "btn-ghost" : "btn-primary"} onClick={() => setOpen(true)}
        aria-label={task ? `Bewerk ${task.title}` : undefined}>
        {task ? "Bewerken" : "Opdracht toevoegen"}
      </button>
      {open && <TaskDialog task={task} projects={projects} projectId={projectId} onClose={() => setOpen(false)} />}
    </>
  );
}

function TaskDialog({ task, projects, projectId, onClose }: {
  task?: Task; projects: ProjectOption[]; projectId?: string; onClose: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [pending, start] = useTransition();
  const [error, setError] = useState("");
  const heading = task ? "Opdracht bewerken" : "Nieuwe opdracht";
  useEffect(() => { dialog.current?.showModal(); }, []);

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    const value = (name: string) => String(fields.get(name) ?? "").trim();
    setError("");
    start(async () => {
      try {
        await saveTaskAction({
          title: value("title"), workstream: value("workstream") as TaskWorkstream,
          status: value("status") as TaskStatus, priority: value("priority") as TaskPriority,
          project_id: value("project_id") || null, due_date: value("due_date") || null,
          next_step: value("next_step") || null, source_url: value("source_url") || null,
        }, task?.id);
        dialog.current?.close();
      } catch {
        setError("Opslaan is mislukt. Controleer de titel, datum, bronlink en projectkeuze.");
      }
    });
  }

  return (
    <dialog ref={dialog} aria-label={heading} onClose={onClose} onCancel={(event) => { if (pending) event.preventDefault(); }}
      className="card fixed inset-0 m-auto max-h-[90dvh] w-[calc(100%-1.5rem)] max-w-lg overflow-y-auto backdrop:bg-black/30 backdrop:backdrop-blur-[3px] shadow-[0_20px_60px_rgb(0_0_0/0.18)]">
      <h2 className="mb-4 text-lg font-semibold text-navy">{heading}</h2>
      <form onSubmit={submit}>
        <fieldset className="space-y-3" disabled={pending}>
          <label className="block text-sm">Titel<input name="title" className="input mt-1" autoFocus required maxLength={160} defaultValue={task?.title} /></label>
          <div className="grid grid-cols-2 gap-2">
            <label className="text-sm">Werkgebied<select name="workstream" aria-label="Werkgebied" className="input mt-1" defaultValue={task?.workstream ?? "klantwerk"}>
              {TASK_WORKSTREAMS.map((area) => <option key={area} value={area}>{TASK_WORKSTREAM_LABELS[area]}</option>)}
            </select></label>
            <label className="text-sm">Project<select name="project_id" aria-label="Project" className="input mt-1" defaultValue={task?.project_id ?? projectId ?? ""}>
              <option value="">Geen project</option>
              {projects.map((project) => <option key={project.id} value={project.id}>{project.name}</option>)}
            </select></label>
            <label className="text-sm">Status<select name="status" aria-label="Status" className="input mt-1" defaultValue={task?.status ?? "te_doen"}>
              {TASK_STATUSES.map((status) => <option key={status} value={status}>{TASK_STATUS_LABELS[status]}</option>)}
            </select></label>
            <label className="text-sm">Prioriteit<select name="priority" aria-label="Prioriteit" className="input mt-1" defaultValue={task?.priority ?? "normaal"}>
              {TASK_PRIORITIES.map((priority) => <option key={priority} value={priority}>{TASK_PRIORITY_LABELS[priority]}</option>)}
            </select></label>
          </div>
          <label className="block text-sm">Deadline<input name="due_date" type="date" className="input mt-1" defaultValue={task?.due_date ?? ""} /></label>
          <label className="block text-sm">Volgende stap<textarea name="next_step" rows={2} maxLength={500} className="input mt-1" defaultValue={task?.next_step ?? ""} /></label>
          <label className="block text-sm">Bronlink<input name="source_url" type="url" maxLength={2000} className="input mt-1" placeholder="https://…" defaultValue={task?.source_url ?? ""} /></label>
          {error && <p role="alert" className="text-sm text-danger">{error}</p>}
          <div className="flex justify-end gap-2">
            <button type="button" className="btn-ghost" onClick={() => dialog.current?.close()}>Annuleren</button>
            <button className="btn-primary">{pending ? "Bezig met opslaan…" : "Opslaan"}</button>
          </div>
        </fieldset>
      </form>
    </dialog>
  );
}

export function TaskStatusSelect({ id, title, status }: Pick<Task, "id" | "title" | "status">) {
  const [pending, start] = useTransition();
  const [value, setValue] = useOptimistic(status);
  const [error, setError] = useState("");
  return (
    <div>
      <select aria-label={`Status van ${title}`} value={value} disabled={pending} className="input h-9 min-w-0 py-1"
        onChange={(event) => {
          const next = event.target.value as TaskStatus;
          setError("");
          start(async () => {
            setValue(next);
            try {
              await updateTaskStatusAction(id, next);
            } catch {
              setError("Status opslaan is mislukt.");
            }
          });
        }}>
        {TASK_STATUSES.map((option) => <option key={option} value={option}>{TASK_STATUS_LABELS[option]}</option>)}
      </select>
      {error && <p role="alert" className="mt-1 text-xs text-danger">{error}</p>}
    </div>
  );
}

export function TaskImport() {
  const [pending, start] = useTransition();
  const [feedback, setFeedback] = useState<{ text: string; error?: boolean }>();

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const file = new FormData(form).get("import_file");
    if (!(file instanceof File) || !file.size || file.size > 500_000) {
      setFeedback({ text: "Kies een JSON-bestand van maximaal 500 kB.", error: true });
      return;
    }
    setFeedback(undefined);
    start(async () => {
      try {
        const result = await importTasksAction(await file.text());
        if ("error" in result && result.error) {
          setFeedback({ text: result.error, error: true });
          return;
        }
        setFeedback({ text: `${result.inserted} toegevoegd. ${result.skipped} stonden al in je overzicht.` });
        form.reset();
      } catch {
        setFeedback({ text: "Importeren is mislukt. Je kunt hetzelfde bestand opnieuw proberen.", error: true });
      }
    });
  }

  return (
    <details className="card text-sm">
      <summary className="cursor-pointer font-medium text-navy">Opdrachten importeren</summary>
      <form onSubmit={submit} className="mt-3 space-y-2">
        <div className="flex flex-wrap items-end gap-2">
          <label className="min-w-0">Cockpit-importbestand<input name="import_file" type="file" accept=".json,application/json" className="input mt-1 block" disabled={pending} required /></label>
          <button className="btn-primary" disabled={pending}>{pending ? "Bezig met importeren…" : "Importeren"}</button>
        </div>
        {feedback && <p role={feedback.error ? "alert" : "status"} className={feedback.error ? "text-danger" : "text-navy"}>{feedback.text}</p>}
      </form>
    </details>
  );
}
