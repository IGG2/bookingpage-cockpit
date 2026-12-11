import type { RoutineCheck } from "@/lib/types";
import type { NewRow, Repo, Table, Tables } from "./repo";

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
};
const STAMP: Partial<Record<Table, "created_at" | "at">> = { contacts: "created_at", deals: "created_at", projects: "created_at", goals: "created_at", notes: "created_at", touchpoints: "at" };

type Store = { [T in Table]: Tables[T][] } & { routine: RoutineCheck[] };
export const emptyStore = (): Store => ({ contacts: [], deals: [], touchpoints: [], projects: [], payments: [], subscriptions: [], fx_rates: [], goals: [], notes: [], routine: [] });

/** In-memory opslag voor demo-modus en tests. */
export class MemoryRepo implements Repo {
  constructor(public store: Store = emptyStore()) {}

  async list<T extends Table>(t: T) { return structuredClone(this.store[t]) as Tables[T][]; }

  async insert<T extends Table>(t: T, row: NewRow<T>) {
    const stamp = STAMP[t];
    const full = { ...DEFAULTS[t], ...(stamp ? { [stamp]: new Date().toISOString() } : {}), ...row, id: crypto.randomUUID() } as Tables[T];
    (this.store[t] as Tables[T][]).push(full);
    return structuredClone(full);
  }

  async update<T extends Table>(t: T, id: string, patch: Partial<Tables[T]>) {
    const row = (this.store[t] as Tables[T][]).find((r) => (r as { id: string }).id === id);
    if (!row) throw new Error(`Niet gevonden: ${t}/${id}`);
    Object.assign(row, patch);
  }

  async remove(t: Table, id: string) {
    (this.store[t] as { id: string }[]) = (this.store[t] as { id: string }[]).filter((r) => r.id !== id);
  }

  async listRoutine() { return structuredClone(this.store.routine); }

  async setRoutine(date: string, done: boolean) {
    const r = this.store.routine.find((x) => x.date === date);
    if (r) r.done = done; else this.store.routine.push({ date, done });
  }
}
