import { SectionNav } from "@/components/ui/SectionNav";
import Link from "next/link";
import { differenceInCalendarDays, parseISO } from "date-fns";
import { getRepo } from "@/data";
import { AddProject, EditProject, StageSelect } from "@/components/projects/ProjectControls";
import { ProjectStatus } from "@/components/projects/ProjectStatus";
import { ProjectBuildPanel } from "@/components/projects/ProjectBuildPanel";
import { EmptyState } from "@/components/ui/EmptyState";
import { tasksHref } from "@/lib/tasks";
import { dealHref, localDay } from "@/lib/today";
import { projectBuildBrief, projectTemplateHref } from "@/lib/project-build";
import { PROJECT_STAGE_LABELS, PROJECT_STAGES, SERVICE_LABELS } from "@/lib/types";

export const dynamic = "force-dynamic";

export default async function ProjectenPage() {
  const repo = await getRepo();
  const [projects, tasks, deals] = await Promise.all([repo.list("projects"), repo.list("tasks"), repo.list("deals")]);
  const dealsById = new Map(deals.map(deal => [deal.id, deal]));
  const today = localDay(new Date());
  const taskProgress = new Map<string, { total: number; done: number; blocked: number }>();
  for (const task of tasks) {
    if (!task.project_id) continue;
    const progress = taskProgress.get(task.project_id) ?? { total: 0, done: 0, blocked: 0 };
    progress.total++;
    if (task.status === "afgerond") progress.done++;
    if (task.status === "geblokkeerd") progress.blocked++;
    taskProgress.set(task.project_id, progress);
  }

  return (
    <div className="space-y-4">
      <header className="flex items-center justify-between gap-3">
        <h1 className="large-title">Projecten</h1>
        <AddProject />
      </header>
      <SectionNav section="Uitvoering" />
      {projects.length === 0 ? <EmptyState title="Nog geen projecten. Een gewonnen deal wordt vanzelf een project." /> : (
        <div className="flex gap-3 overflow-x-auto pb-2 snap-x">
          {PROJECT_STAGES.map((stage) => {
            const col = projects.filter((p) => p.stage === stage);
            return (
              <section key={stage} data-testid={`fase-${stage}`} className="min-w-[260px] w-[260px] shrink-0 snap-start bg-white/50 rounded-2xl p-2">
                <h2 className="px-2 py-1 text-sm font-medium flex justify-between">{PROJECT_STAGE_LABELS[stage]}<span className="text-muted">{col.length}</span></h2>
                <div className="space-y-2">
                  {col.map((p) => {
                    const days = p.deadline ? differenceInCalendarDays(parseISO(p.deadline), parseISO(today)) : null;
                    const urgent = days !== null && days < 3 && stage !== "live" && stage !== "onderhoud";
                    const progress = taskProgress.get(p.id);
                    const demo = p.deal_id ? dealsById.get(p.deal_id)?.demo_url : null;
                    const demoUrl = demo && /^https?:\/\//i.test(demo) ? demo : null;
                    return (
                      <article key={p.id} id={`project-${p.id}`} className="card scroll-mt-4 p-3 text-sm space-y-2">
                        <div className="font-medium">{p.name}</div>
                        <div className="flex flex-wrap gap-1">
                          {p.type && <span className="pill">{SERVICE_LABELS[p.type]}</span>}
                          {!!progress?.blocked && <span className="pill text-danger">{progress.blocked} geblokkeerd</span>}
                          {p.deadline && <span className={`pill ${urgent ? "bg-danger! text-white!" : ""}`}>Deadline {p.deadline}</span>}
                        </div>
                        {p.intake_materials && <p className="break-words text-xs text-muted"><strong>Nog nodig:</strong> {p.intake_materials}</p>}
                        <div className="flex flex-wrap gap-x-3 gap-y-2 text-xs text-accent">
                          {p.deal_id && <Link href={dealHref(p.deal_id)} className="hover:underline">Klantkaart</Link>}
                          {demoUrl && <a href={demoUrl} target="_blank" rel="noreferrer" className="hover:underline">Bestaande demo ↗</a>}
                          <Link href={projectTemplateHref(p.id)} className="hover:underline">Kies bouwplan</Link>
                        </div>
                        <div className="flex flex-wrap gap-x-3 text-xs text-accent">
                          {p.build_session_url && <a href={p.build_session_url} target="_blank" rel="noreferrer">Claude-sessie ↗</a>}
                          {p.build_pr_url && <a href={p.build_pr_url} target="_blank" rel="noreferrer">Pull request ↗</a>}
                          {p.build_preview_url && <a href={p.build_preview_url} target="_blank" rel="noreferrer">Bouwpreview ↗</a>}
                        </div>
                        <ProjectBuildPanel id={p.id} values={{ build_brief: p.build_brief, build_session_url: p.build_session_url, build_pr_url: p.build_pr_url, build_preview_url: p.build_preview_url, build_evidence: p.build_evidence }} brief={projectBuildBrief(p, demoUrl)} />
                        <details>
                          <summary className="cursor-pointer text-xs text-accent">Checklist van intake tot live</summary>
                          <ol className="mt-2 space-y-1 text-xs">
                            {PROJECT_STAGES.filter((step) => step !== "onderhoud").map((step) => {
                              const complete = PROJECT_STAGES.indexOf(step) < PROJECT_STAGES.indexOf(stage) || (step === "live" && stage === "live");
                              return <li key={step} aria-current={step === stage ? "step" : undefined} className={complete ? "text-moss" : "text-muted"}>
                                {complete ? "✓" : step === stage ? "●" : "○"} {PROJECT_STAGE_LABELS[step]}{step === stage && step !== "live" && " · Nu"}
                              </li>;
                            })}
                          </ol>
                        </details>
                        <details>
                          <summary className="cursor-pointer text-xs text-muted">Technische status</summary>
                          <ProjectStatus repo={p.github_repo} vercel={p.vercel_project} />
                        </details>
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
