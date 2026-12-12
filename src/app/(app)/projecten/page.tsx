import Link from "next/link";
import { differenceInCalendarDays, parseISO } from "date-fns";
import { getRepo } from "@/data";
import { AddProject, EditProject, StageSelect } from "@/components/projects/ProjectControls";
import { ProjectStatus } from "@/components/projects/ProjectStatus";
import { EmptyState } from "@/components/ui/EmptyState";
import { tasksHref } from "@/lib/tasks";
import { localDay } from "@/lib/today";
import { PROJECT_STAGE_LABELS, PROJECT_STAGES, SERVICE_LABELS } from "@/lib/types";

export const dynamic = "force-dynamic";

export default async function ProjectenPage() {
  const repo = await getRepo();
  const [projects, tasks] = await Promise.all([repo.list("projects"), repo.list("tasks")]);
  const today = localDay(new Date());
  const taskProgress = new Map<string, { total: number; done: number }>();
  for (const task of tasks) {
    if (!task.project_id) continue;
    const progress = taskProgress.get(task.project_id) ?? { total: 0, done: 0 };
    progress.total++;
    if (task.status === "afgerond") progress.done++;
    taskProgress.set(task.project_id, progress);
  }

  return (
    <div className="space-y-4">
      <header className="flex items-center justify-between gap-3">
        <h1 className="large-title">Projecten</h1>
        <AddProject />
      </header>
      {projects.length === 0 ? <EmptyState title="Nog geen projecten. Een gewonnen deal wordt vanzelf een project." /> : (
        <div className="flex gap-3 overflow-x-auto pb-2 snap-x">
          {PROJECT_STAGES.map((stage) => {
            const col = projects.filter((p) => p.stage === stage);
            return (
              <section key={stage} data-testid={`fase-${stage}`} className="min-w-[260px] w-[260px] shrink-0 snap-start bg-ink/[0.04] rounded-2xl p-2">
                <h2 className="px-2 py-1 text-sm font-medium flex justify-between">{PROJECT_STAGE_LABELS[stage]}<span className="text-muted">{col.length}</span></h2>
                <div className="space-y-2">
                  {col.map((p) => {
                    const days = p.deadline ? differenceInCalendarDays(parseISO(p.deadline), parseISO(today)) : null;
                    const urgent = days !== null && days < 3 && stage !== "live" && stage !== "onderhoud";
                    const progress = taskProgress.get(p.id);
                    return (
                      <article key={p.id} className="card p-3 text-sm space-y-2">
                        <div className="font-medium">{p.name}</div>
                        <div className="flex flex-wrap gap-1">
                          {p.type && <span className="pill">{SERVICE_LABELS[p.type]}</span>}
                          {p.deadline && <span className={`pill ${urgent ? "bg-danger! text-white!" : ""}`}>Deadline {p.deadline}</span>}
                        </div>
                        <ProjectStatus repo={p.github_repo} vercel={p.vercel_project} />
                        {p.live_url && <a href={p.live_url} target="_blank" className="text-xs text-accent hover:underline">Live bekijken</a>}
                        <Link href={tasksHref({ project: p.id })} className="block text-xs text-accent hover:underline">
                          {progress ? `${progress.done} van ${progress.total} opdrachten afgerond` : "Opdrachten bekijken"}
                        </Link>
                        <StageSelect id={p.id} name={p.name} stage={p.stage} />
                        <EditProject p={p} />
                      </article>
                    );
                  })}
                </div>
              </section>
            );
          })}
        </div>
      )}
    </div>
  );
}
