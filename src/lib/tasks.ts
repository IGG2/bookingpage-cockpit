import { TASK_PRIORITIES, TASK_STATUSES, TASK_WORKSTREAMS, type Task, type TaskStatus, type TaskWorkstream } from "./types";

export type TaskFilters = {
  q?: string;
  status?: TaskStatus | "open" | "te_laat";
  workstream?: TaskWorkstream;
  project?: string;
};

export function readTaskFilters(params: Record<string, string | string[] | undefined>): TaskFilters {
  const { q, status, workstream, project } = params;
  return {
    q: typeof q === "string" ? q.trim().slice(0, 160) : undefined,
    status: ([...TASK_STATUSES, "open", "te_laat"] as const).find((value) => value === status),
    workstream: TASK_WORKSTREAMS.find((value) => value === workstream),
    project: typeof project === "string" && /^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i.test(project) ? project.toLowerCase() : undefined,
  };
}

export function tasksHref(filters: TaskFilters = {}, taskId?: string) {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(filters)) if (value) params.set(key, value);
  const query = params.toString();
  const anchor = taskId ? `#taak-${taskId}` : "";
  return `/opdrachten${query ? `?${query}` : ""}${anchor}`;
}

export function taskIsOverdue(task: Task, today: string) {
  return task.status !== "afgerond" && task.due_date !== null && task.due_date < today;
}

export function taskStats(tasks: Task[], today: string) {
  let completed = 0;
  let blocked = 0;
  let overdue = 0;
  for (const task of tasks) {
    if (task.status === "afgerond") completed++;
    if (task.status === "geblokkeerd") blocked++;
    if (taskIsOverdue(task, today)) overdue++;
  }
  return { completed, open: tasks.length - completed, blocked, overdue, total: tasks.length };
}

function taskOrder(task: Task, today: string) {
  if (task.status === "afgerond") return 4;
  if (taskIsOverdue(task, today)) return 0;
  if (task.status === "geblokkeerd" || task.due_date === today) return 1;
  if (task.priority === "hoog") return 2;
  return 3;
}

export function sortTasks(tasks: Task[], today: string) {
  return [...tasks].sort((a, b) => {
    const order = taskOrder(a, today) - taskOrder(b, today);
    if (order) return order;
    if (a.status === "afgerond") return b.updated_at.localeCompare(a.updated_at);
    return (a.due_date ?? "9999").localeCompare(b.due_date ?? "9999")
      || TASK_PRIORITIES.indexOf(a.priority) - TASK_PRIORITIES.indexOf(b.priority)
      || b.updated_at.localeCompare(a.updated_at);
  });
}

export function filterTasks(tasks: Task[], filters: TaskFilters, projectNames: Map<string, string>, today: string) {
  const query = filters.q?.toLocaleLowerCase("nl");
  return tasks.filter((task) => {
    if (filters.workstream && task.workstream !== filters.workstream) return false;
    if (filters.project && task.project_id !== filters.project) return false;
    if (filters.status === "open" && task.status === "afgerond") return false;
    if (filters.status === "te_laat" && !taskIsOverdue(task, today)) return false;
    if (filters.status && filters.status !== "open" && filters.status !== "te_laat" && filters.status !== task.status) return false;
    return !query || [task.title, task.next_step, projectNames.get(task.project_id ?? "")].some((value) => value?.toLocaleLowerCase("nl").includes(query));
  });
}
