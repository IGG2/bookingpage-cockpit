import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { ProjectAiReview, ProjectAiStart } from "@/components/tasks/ProjectAiControls";
import { loadProjectAi } from "@/data/project-ai";
import { AI_PHASE_GUIDANCE, AI_PROVIDER_LABELS, AI_RUN_LABELS, staleRun } from "@/lib/project-ai";
import { PROJECT_STAGE_LABELS, TASK_STATUS_LABELS } from "@/lib/types";

export const dynamic = "force-dynamic";

const date = new Intl.DateTimeFormat("nl-NL", {
  timeZone: "America/Paramaribo", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit",
});

export default async function Page({ params }: { params: Promise<{ taskId: string }> }) {
  const { taskId } = await params;
  if (!z.uuid().safeParse(taskId).success) notFound();
  const item = await loadProjectAi(taskId);
  if (!item) notFound();
  const { task, project, runs, providers, demo, historyAvailable } = item;
  const active = runs.some(run => run.status === "review" || (run.status === "running" && !staleRun(run)));
  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <Link href={`/opdrachten?project=${project.id}#taak-${task.id}`} className="text-sm text-accent hover:underline">Terug naar projectopdrachten</Link>
      <header className="space-y-1">
        <p className="text-sm text-muted">{project.name} · {PROJECT_STAGE_LABELS[project.stage]}</p>
        <h1 className="large-title break-words">{task.title}</h1>
        <p className="text-sm text-muted">AI-uitvoering · {TASK_STATUS_LABELS[task.status]}</p>
      </header>
      {demo && <p className="text-sm text-muted">Simulatie met fictieve gegevens.</p>}
      {!historyAvailable && <p className="card text-sm">De geschiedenis is tijdelijk niet beschikbaar.</p>}
      {historyAvailable && task.status !== "afgerond" && !active && (
        providers.length > 0
          ? <ProjectAiStart key={runs[0]?.id ?? taskId} taskId={taskId} providers={providers} demo={demo}
              placeholder={AI_PHASE_GUIDANCE[project.stage]} />
          : <p className="card text-sm">Voor deze werkruimte is nog geen AI-uitvoerder ingeschakeld.</p>
      )}
      <section className="space-y-2" aria-labelledby="ai-run-history">
        <h2 id="ai-run-history" className="text-base font-semibold text-navy">Uitvoeringen</h2>
        {historyAvailable && runs.length === 0 && <p className="text-sm text-muted">Deze opdracht heeft nog geen uitvoeringen.</p>}
        {runs.map(run => (
          <article key={run.id} className="card space-y-3">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="font-semibold text-navy">{AI_PROVIDER_LABELS[run.provider]}</h3>
              <span className="pill">{staleRun(run) ? "Uitvoering verlopen" : AI_RUN_LABELS[run.status]}</span>
              <time className="text-xs text-muted" dateTime={run.created_at}>{date.format(new Date(run.created_at))}</time>
              <span className="text-xs text-muted">{PROJECT_STAGE_LABELS[run.phase]}</span>
            </div>
            <details>
              <summary className="cursor-pointer text-sm text-accent">Opdrachttekst</summary>
              <p className="mt-2 whitespace-pre-wrap break-words text-sm">{run.brief}</p>
            </details>
            {run.result && <p className="whitespace-pre-wrap break-words rounded-xl bg-bg/60 p-3 text-sm">{run.result}</p>}
            {run.error && <p className="text-sm text-red-800">{run.error}</p>}
            {run.status === "running" && !staleRun(run) && <Link className="text-sm text-accent underline" href={`/opdrachten/${taskId}/ai`}>Status verversen</Link>}
            {run.status === "review" && <ProjectAiReview taskId={taskId} runId={run.id}
              canApprove={task.status !== "afgerond" && run.project_id === project.id && run.phase === project.stage} />}
          </article>
        ))}
      </section>
    </div>
  );
}
