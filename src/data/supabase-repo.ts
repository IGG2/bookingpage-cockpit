import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { ImportedProspect, ImportedSystem, ImportedTask, IntakeKeyInfo, NewRow, ProspectImportResult, Repo, Table, Tables } from "./repo";

/** Supabase-opslag; RLS beperkt alles tot de workspace van de gebruiker. */
export class SupabaseRepo implements Repo {
  constructor(private sb: SupabaseClient, private ws: string) {}

  private check<T>(r: { data: T | null; error: { message: string } | null }): T {
    if (r.error) throw new Error(r.error.message);
    return r.data as T;
  }

  /** Gepagineerd (PostgREST geeft max. 1000 rijen per verzoek), zodat grote lijsten nooit worden afgekapt. */
  async list<T extends Table>(t: T) {
    const rows: Tables[T][] = [];
    const pageSize = 500;
    let lastId: string | undefined;
    while (true) {
      let query = this.sb.from(t).select("*").eq("workspace_id", this.ws).order("id").limit(pageSize);
      if (lastId) query = query.gt("id", lastId);
      const page = this.check(await query) as Tables[T][];
      rows.push(...page);
      if (page.length < pageSize) break;
      lastId = (page[page.length - 1] as { id: string }).id;
    }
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
  /** Eén RPC = één transactie; RLS en lidmaatschap worden in de database gecontroleerd. */
  async importProspects(rows: ImportedProspect[]) {
    return this.check(await this.sb.rpc("import_prospects", { p_workspace: this.ws, p_rows: rows })) as ProspectImportResult;
  }
  async importSystemProspects(rows: ImportedSystem[]) {
    return this.check(await this.sb.rpc("import_system_prospects", { p_workspace: this.ws, p_rows: rows })) as ProspectImportResult;
  }
  async listIntakeKeys() {
    return this.check(await this.sb.from("intake_keys").select("id, label, key_prefix, created_at, revoked_at, last_used_at")
      .eq("workspace_id", this.ws).order("created_at", { ascending: false })) as IntakeKeyInfo[];
  }
  async createIntakeKey(key: { hash: string; prefix: string; label: string }) {
    // Eén transactie in de database: vorige intrekken + nieuwe hash invoegen (mislukt het, dan blijft de oude actief).
    this.check(await this.sb.rpc("rotate_intake_key", { p_workspace: this.ws, p_prefix: key.prefix, p_hash: key.hash, p_label: key.label }));
  }
  async revokeIntakeKey(id: string) {
    this.check(await this.sb.from("intake_keys").update({ revoked_at: new Date().toISOString() }).eq("workspace_id", this.ws).eq("id", id).is("revoked_at", null));
  }
  async listRoutine() {
    return this.check(await this.sb.from("routine_checks").select("date, done").eq("workspace_id", this.ws)) as { date: string; done: boolean }[];
  }
  async setRoutine(date: string, done: boolean) {
    this.check(await this.sb.from("routine_checks").upsert({ workspace_id: this.ws, date, done }));
  }
}
