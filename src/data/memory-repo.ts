import type { RoutineCheck } from "@/lib/types";
import type { ImportedTask, NewRow, Repo, Table, Tables } from "./repo";

const DEFAULTS: { [T in Table]: Partial<Tables[T]> } = {
  contacts: { company: null, industry: null, phone: null, email: null, instagram: null, source_channel: null },
  deals: { service: null, value_cents: 0, currency: "SRD", stage: "nieuw", probability: 20, next_action: null, next_action_date: null, expected_close: null },
  touchpoints: { note: null, replied: false },
  projects: { deal_id: null, type: null, stage: "intake", deadline: null, github_repo: null, vercel_project: null, live_url: null },
  payments: { project_id: null },
  subscriptions: { contact_id: null, project_id: null, status: "actief" },
  fx_rates: {},
  goals: { current: 0 },
  notes: { contact_id: null },
  tasks: { project_id: null, status: "te_doen", priority: "normaal", due_date: null, next_step: null, source_url: null, import_key: null },
};
const STAMP: Partial<Record<Table, "created_at" | "at">> = { contacts: "created_at", deals: "created_at", projects: "created_at", goals: "created_at", notes: "created_at", tasks: "created_at", touchpoints: "at" };

type Store = { [T in Table]: Tables[T][] } & { routine: RoutineCheck[] };
export const emptyStore = (): Store => ({ contacts: [], deals: [], touchpoints: [], projects: [], payments: [], subscriptions: [], fx_rates: [], goals: [], notes: [], tasks: [], routine: [] });

/** In-memory opslag voor demo-modus en tests. */
export class MemoryRepo implements Repo {
  constructor(public store: Store = emptyStore()) {}

  async list<T extends Table>(t: T) { return structuredClone(this.store[t]) as Tables[T][]; }

  async insert<T extends Table>(t: T, row: NewRow<T>) {
    const stamp = STAMP[t];
    const now = new Date().toISOString();
    const full = { ...DEFAULTS[t], ...(stamp ? { [stamp]: now } : {}), ...(t === "tasks" ? { updated_at: now } : {}), ...row, id: crypto.randomUUID() } as Tables[T];
    (this.store[t] as Tables[T][]).push(full);
    return structuredClone(full);
  }

  async update<T extends Table>(t: T, id: string, patch: Partial<Tables[T]>) {
    const row = (this.store[t] as Tables[T][]).find((r) => (r as { id: string }).id === id);
    if (!row) throw new Error(`Niet gevonden: ${t}/${id}`);
    Object.assign(row, patch);
    if (t === "tasks") (row as Tables["tasks"]).updated_at = new Date().toISOString();
  }

  async remove(t: Table, id: string) {
    (this.store[t] as { id: string }[]) = (this.store[t] as { id: string }[]).filter((r) => r.id !== id);
    if (t === "projects") {
      for (const task of this.store.tasks) {
        if (task.project_id === id) {
          task.project_id = null;
          task.updated_at = new Date().toISOString();
        }
      }
    }
  }

  async importTasks(tasks: ImportedTask[]) {
    const known = new Set(this.store.tasks.map((task) => task.import_key));
    const now = new Date().toISOString();
    const inserts: Tables["tasks"][] = [];
    for (const task of tasks) {
      if (known.has(task.import_key)) continue;
      known.add(task.import_key);
      inserts.push({ ...task, id: crypto.randomUUID(), project_id: null, created_at: now, updated_at: now });
    }
    this.store.tasks.push(...inserts);
    return inserts.length;
  }

  async listRoutine() { return structuredClone(this.store.routine); }

  async setRoutine(date: string, done: boolean) {
    const r = this.store.routine.find((x) => x.date === date);
    if (r) r.done = done; else this.store.routine.push({ date, done });
  }
}
