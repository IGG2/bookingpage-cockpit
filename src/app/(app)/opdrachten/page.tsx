import { SectionNav } from "@/components/ui/SectionNav";
import Link from "next/link";
import { format, parseISO } from "date-fns";
import { nl } from "date-fns/locale";
import { TaskEditor, TaskImport, TaskStatusSelect } from "@/components/tasks/TaskControls";
import { EmptyState } from "@/components/ui/EmptyState";
import { getRepo } from "@/data";
import { listProjectAiStatuses } from "@/data/project-ai";
import { AI_RUN_LABELS } from "@/lib/project-ai";
import { filterTasks, readTaskFilters, sortTasks, taskIsOverdue, taskStats, tasksHref } from "@/lib/tasks";
import { localDay } from "@/lib/today";
import {
  TASK_STATUSES, TASK_STATUS_LABELS, TASK_WORKSTREAMS, TASK_WORKSTREAM_LABELS, type TaskStatus,
} from "@/lib/types";

export const dynamic = "force-dynamic";

const statusStyles: Record<TaskStatus, string> = {
  te_doen: "bg-bg text-navy",
  bezig: "bg-blue-50 text-blue-800",
  wacht_op_feedback: "bg-gold-soft text-amber-900",
  geblokkeerd: "bg-red-50 text-red-800",
  afgerond: "bg-emerald-50 text-emerald-800",
};

export default async function OpdrachtenPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const filters = readTaskFilters(await searchParams);
  const repo = await getRepo();
  const [tasks, projects, aiStatuses] = await Promise.all([repo.list("tasks"), repo.list("projects"), listProjectAiStatuses()]);
  const projectOptions = projects.map(({ id, name }) => ({ id, name })).sort((a, b) => a.name.localeCompare(b.name, "nl"));
  const projectNames = new Map(projectOptions.map((project) => [project.id, project.name]));
  const projectName = projectNames.get(filters.project ?? "");
  const today = localDay(new Date());
  const scoped = filters.project ? tasks.filter((task) => task.project_id === filters.project) : tasks;
  const stats = taskStats(scoped, today);
  const visible = sortTasks(filterTasks(tasks, filters, projectNames, today), today);
  const clearHref = tasksHref({ project: filters.project });
  const counters = [
    { label: "Open", value: stats.open, status: "open", color: "text-navy" },
    { label: "Te laat", value: stats.overdue, status: "te_laat", color: stats.overdue ? "text-red-800" : "text-navy" },
    { label: "Geblokkeerd", value: stats.blocked, status: "geblokkeerd", color: stats.blocked ? "text-red-800" : "text-navy" },
    { label: "Afgerond", value: stats.completed, status: "afgerond", color: "text-emerald-800" },
  ] as const;
  const areas = TASK_WORKSTREAMS.map((area) => ({ area, ...taskStats(scoped.filter((task) => task.workstream === area), today) }));

  return (
    <div className="space-y-4">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <h1 className="large-title">Opdrachten</h1>
          {filters.project && (
            <p className="mt-1 flex flex-wrap items-baseline gap-x-3 text-sm text-muted">
              <span className="break-words">{projectName ?? "Project niet gevonden"}</span>
              <Link href={tasksHref()} className="text-accent hover:underline">Alle projecten</Link>
            </p>
          )}
        </div>
        <TaskEditor projects={projectOptions} projectId={projectName ? filters.project : undefined} />
      </header>
      <SectionNav section="Uitvoering" />

      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 sm:gap-3" aria-label="Statusoverzicht">
        {counters.map((counter) => (
          <Link key={counter.status} href={tasksHref({ project: filters.project, status: counter.status })}
            aria-current={filters.status === counter.status ? "true" : undefined}
            className={`card flex flex-col gap-1 transition-colors hover:border-navy/30 ${filters.status === counter.status ? "ring-1 ring-navy" : ""}`}>
            <span className="text-sm text-muted">{counter.label}</span>
            <span className={`text-2xl font-semibold tabular-nums ${counter.color}`}>{counter.value}</span>
          </Link>
        ))}
      </div>

      {stats.total > 0 && (
        <section className="card" aria-labelledby="voortgang">
          <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
            <h2 id="voortgang" className="text-sm font-semibold text-navy">Voortgang per werkgebied</h2>
            <p className="text-sm text-muted">{stats.completed} van {stats.total} afgerond</p>
          </div>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 xl:grid-cols-6">
            {areas.filter((area) => area.total > 0).map(({ area, completed, total }) => (
              <Link key={area} href={tasksHref({ project: filters.project, workstream: area })}
                className={`rounded-xl bg-bg/60 px-3 py-2.5 hover:bg-bg ${area === filters.workstream ? "ring-1 ring-navy" : ""}`}>
                <span className="block text-sm font-medium text-navy">{TASK_WORKSTREAM_LABELS[area]}</span>
                <span className="my-2 block h-1.5 overflow-hidden rounded-full bg-line" aria-hidden>
                  <span className="block h-full rounded-full bg-gold" style={{ width: `${completed / total * 100}%` }} />
                </span>
                <span className="text-xs text-muted">{completed} van {total} afgerond</span>
              </Link>
            ))}
          </div>
        </section>
      )}

      <form key={tasksHref(filters)} action="/opdrachten" className="card grid grid-cols-2 items-end gap-2 lg:grid-cols-[minmax(0,1.5fr)_repeat(3,minmax(0,1fr))_auto]">
        <label className="col-span-2 text-sm lg:col-span-1">Zoeken<input name="q" type="search" className="input mt-1" maxLength={160} defaultValue={filters.q} placeholder="Titel, volgende stap of project" /></label>
        <label className="text-sm">Werkgebied<select name="workstream" aria-label="Werkgebied" className="input mt-1" defaultValue={filters.workstream ?? ""}>
          <option value="">Alle werkgebieden</option>
          {TASK_WORKSTREAMS.map((area) => <option key={area} value={area}>{TASK_WORKSTREAM_LABELS[area]}</option>)}
        </select></label>
        <label className="text-sm">Status<select name="status" aria-label="Status" className="input mt-1" defaultValue={filters.status ?? ""}>
          <option value="">Alle statussen</option>
          <option value="open">Alle open opdrachten</option>
          <option value="te_laat">Te laat</option>
          {TASK_STATUSES.map((status) => <option key={status} value={status}>{TASK_STATUS_LABELS[status]}</option>)}
        </select></label>
        <label className="text-sm">Project<select name="project" aria-label="Project" className="input mt-1" defaultValue={filters.project ?? ""}>
          <option value="">Alle projecten</option>
          {projectOptions.map((project) => <option key={project.id} value={project.id}>{project.name}</option>)}
        </select></label>
        <button className="btn-primary">Filteren</button>
      </form>

      <section aria-labelledby="opdrachten-lijst" className="space-y-2">
        <div className="flex items-center justify-between gap-2 px-1">
          <h2 id="opdrachten-lijst" className="text-sm font-semibold text-navy">{visible.length} {visible.length === 1 ? "opdracht" : "opdrachten"}</h2>
          {(filters.q || filters.status || filters.workstream) && <Link href={clearHref} className="text-sm text-accent hover:underline">Filters wissen</Link>}
        </div>
        {visible.length === 0 ? <EmptyState title={scoped.length ? "Geen opdrachten gevonden" : "Nog geen opdrachten"} /> : (
          <ul className="space-y-2">
            {visible.map((task) => {
              const overdue = taskIsOverdue(task, today);
              const project = projectNames.get(task.project_id ?? "");
              return (
                <li key={task.id} id={`taak-${task.id}`} className="card grid scroll-mt-4 gap-3 target:ring-2 target:ring-gold sm:grid-cols-[minmax(0,1fr)_auto] sm:items-start">
                  <div className="min-w-0 space-y-1.5">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted">
                      <span>{TASK_WORKSTREAM_LABELS[task.workstream]}</span>
                      {project && <Link href={tasksHref({ project: task.project_id ?? undefined })} className="break-words text-accent hover:underline">{project}</Link>}
                      <span className={`pill ${statusStyles[task.status]}`}>{TASK_STATUS_LABELS[task.status]}</span>
                      {aiStatuses[task.id] && <span className="pill">AI · {AI_RUN_LABELS[aiStatuses[task.id]]}</span>}
                      {task.priority === "hoog" && <span className="pill bg-gold-soft! text-amber-900!">Hoge prioriteit</span>}
                    </div>
                    <h3 className="break-words font-semibold text-navy">{task.title}</h3>
                    {task.next_step && <p className="whitespace-pre-line break-words text-sm text-muted">{task.next_step}</p>}
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted">
                      {task.due_date && (
                        <time dateTime={task.due_date} className={overdue ? "font-medium text-red-800" : ""}>
                          {overdue ? "Te laat · " : task.status !== "afgerond" && task.due_date === today ? "Vandaag · " : "Deadline · "}
                          {format(parseISO(task.due_date), "d MMM yyyy", { locale: nl })}
                        </time>
                      )}
                      {task.priority === "laag" && <span>Lage prioriteit</span>}
                      {task.source_url && <a href={task.source_url} target="_blank" rel="noopener noreferrer" className="text-accent hover:underline">Bron openen <span aria-hidden>↗</span></a>}
                    </div>
                  </div>
                  <div className="grid grid-cols-[minmax(0,1fr)_auto] gap-2 sm:w-64 sm:items-start">
                    <TaskStatusSelect id={task.id} title={task.title} status={task.status} />
                    <TaskEditor task={task} projects={projectOptions} />
                    {project && <Link href={`/opdrachten/${task.id}/ai`} className="col-span-2 justify-self-start text-sm text-accent hover:underline"
                      aria-label={`AI-uitvoering voor ${task.title}`}>AI-uitvoering</Link>}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <TaskImport />
    </div>
  );
}
