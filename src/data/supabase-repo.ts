import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { ImportedTask, NewRow, Repo, Table, Tables } from "./repo";

/** Supabase-opslag; RLS beperkt alles tot de workspace van de gebruiker. */
export class SupabaseRepo implements Repo {
  constructor(private sb: SupabaseClient, private ws: string) {}

  private check<T>(r: { data: T | null; error: { message: string } | null }): T {
    if (r.error) throw new Error(r.error.message);
    return r.data as T;
  }

  async list<T extends Table>(t: T) {
    if (t === "tasks") {
      const tasks: Tables["tasks"][] = [];
      const pageSize = 500;
      let lastId: string | undefined;
      while (true) {
        let query = this.sb.from("tasks").select("*").eq("workspace_id", this.ws).order("id").limit(pageSize);
        if (lastId) query = query.gt("id", lastId);
        const page = this.check(await query) as Tables["tasks"][];
        tasks.push(...page);
        if (page.length < pageSize) return tasks as Tables[T][];
        lastId = page[page.length - 1].id;
      }
    }
    const rows = this.check(await this.sb.from(t).select("*").eq("workspace_id", this.ws)) as Tables[T][];
    // numeric komt als string terug uit PostgREST
    return t === "fx_rates" ? (rows.map((r) => ({ ...r, usd_to_srd: Number((r as Tables["fx_rates"]).usd_to_srd) })) as Tables[T][]) : rows;
  }
  async insert<T extends Table>(t: T, row: NewRow<T>) {
    return this.check(await this.sb.from(t).insert({ ...row, workspace_id: this.ws }).select().single()) as Tables[T];
  }
  async update<T extends Table>(t: T, id: string, patch: Partial<Tables[T]>) {
    const row = this.check(await this.sb.from(t).update(patch as Record<string, unknown>)
      .eq("workspace_id", this.ws).eq("id", id).select("id").maybeSingle());
    if (!row) throw new Error(`Niet gevonden: ${t}/${id}`);
  }
  async remove(t: Table, id: string) {
    this.check(await this.sb.from(t).delete().eq("workspace_id", this.ws).eq("id", id));
  }
  async importTasks(tasks: ImportedTask[]) {
    const rows = tasks.map((task) => ({ ...task, workspace_id: this.ws }));
    const inserted = this.check(await this.sb.from("tasks")
      .upsert(rows, { onConflict: "workspace_id,import_key", ignoreDuplicates: true }).select("id"));
    return inserted.length;
  }
  async listRoutine() {
    return this.check(await this.sb.from("routine_checks").select("date, done").eq("workspace_id", this.ws)) as { date: string; done: boolean }[];
  }
  async setRoutine(date: string, done: boolean) {
    this.check(await this.sb.from("routine_checks").upsert({ workspace_id: this.ws, date, done }));
  }
}
