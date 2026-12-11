import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { NewRow, Repo, Table, Tables } from "./repo";

/** Supabase-opslag; RLS beperkt alles tot de workspace van de gebruiker. */
export class SupabaseRepo implements Repo {
  constructor(private sb: SupabaseClient, private ws: string) {}

  private check<T>(r: { data: T | null; error: { message: string } | null }): T {
    if (r.error) throw new Error(r.error.message);
    return r.data as T;
  }

  async list<T extends Table>(t: T) {
    const rows = this.check(await this.sb.from(t).select("*")) as Tables[T][];
    // numeric komt als string terug uit PostgREST
    return t === "fx_rates" ? (rows.map((r) => ({ ...r, usd_to_srd: Number((r as Tables["fx_rates"]).usd_to_srd) })) as Tables[T][]) : rows;
  }
  async insert<T extends Table>(t: T, row: NewRow<T>) {
    return this.check(await this.sb.from(t).insert({ ...row, workspace_id: this.ws }).select().single()) as Tables[T];
  }
  async update<T extends Table>(t: T, id: string, patch: Partial<Tables[T]>) {
    this.check(await this.sb.from(t).update(patch as Record<string, unknown>).eq("id", id));
  }
  async remove(t: Table, id: string) {
    this.check(await this.sb.from(t).delete().eq("id", id));
  }
  async listRoutine() {
    return this.check(await this.sb.from("routine_checks").select("date, done")) as { date: string; done: boolean }[];
  }
  async setRoutine(date: string, done: boolean) {
    this.check(await this.sb.from("routine_checks").upsert({ workspace_id: this.ws, date, done }));
  }
}
