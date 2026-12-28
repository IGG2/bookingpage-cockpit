import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { CustomerAppointment, IntakeRun, Note } from "@/lib/types";
import type { ContactMoment, ImportedProspect, ImportedTask, IntakeKeyInfo, NewRow, ProspectImportResult, Repo, RowMatch, Table, Tables } from "./repo";

/** Supabase-opslag; RLS beperkt alles tot de workspace van de gebruiker. */
export class SupabaseRepo implements Repo {
  constructor(private sb: SupabaseClient, private ws: string) {}

  private check<T>(r: { data: T | null; error: { message: string } | null }): T {
    if (r.error) throw new Error(r.error.message);
    return r.data as T;
  }

  /** Gepagineerd (PostgREST geeft max. 1000 rijen per verzoek), zodat grote lijsten nooit worden afgekapt. */
  async list<T extends Table>(t: T, match?: RowMatch<T>) {
    if (match?.values.length === 0) return [];
    return this.readRows(t, match);
  }

  private async readRows<T extends Table>(t: T, match?: RowMatch<T>) {
    const rows: Tables[T][] = [];
    const pageSize = 500;
    let lastId: string | undefined;
    while (true) {
      let query = this.sb.from(t).select("*").eq("workspace_id", this.ws).order("id").limit(pageSize);
      if (match) query = query.in(String(match.column), match.values);
      if (lastId) query = query.gt("id", lastId);
      const result = await query;
      if (result.error) throw Object.assign(new Error(result.error.message), { code: result.error.code });
      const page = result.data as Tables[T][];
      rows.push(...page);
      if (page.length < pageSize) break;
      lastId = (page[page.length - 1] as { id: string }).id;
    }
    // numeric komt als string terug uit PostgREST
    return t === "fx_rates" ? (rows.map((r) => ({ ...r, usd_to_srd: Number((r as Tables["fx_rates"]).usd_to_srd) })) as Tables[T][]) : rows;
  }
  async listCustomerAppointments(contactId: string) {
    try {
      return { appointments: await this.list("customer_appointments", { column: "contact_id", values: [contactId] }), available: true };
    } catch (error) {
      if (error && typeof error === "object" && "code" in error && ["42P01", "PGRST205"].includes(String(error.code))) {
        return { appointments: [], available: false };
      }
      throw error;
    }
  }
  async setCustomerAppointmentStatus(contactId: string, appointmentId: string, status: CustomerAppointment["status"]) {
    const row = this.check(await this.sb.from("customer_appointments").update({ status })
      .eq("workspace_id", this.ws).eq("contact_id", contactId).eq("id", appointmentId).select("id").maybeSingle());
    return !!row;
  }
  async insert<T extends Table>(t: T, row: NewRow<T>) {
    return this.check(await this.sb.from(t).insert({ ...row, workspace_id: this.ws }).select().single()) as Tables[T];
  }
  async saveBookingQuoteNote(note: Pick<Note, "id" | "contact_id" | "body">) {
    this.check(await this.sb.from("notes").upsert({ ...note, workspace_id: this.ws }, { onConflict: "id", ignoreDuplicates: true }));
    const saved = this.check(await this.sb.from("notes").select("id, contact_id, body, created_at")
      .eq("workspace_id", this.ws).eq("id", note.id).maybeSingle()) as Note | null;
    if (!saved || saved.contact_id !== note.contact_id || saved.body !== note.body) throw new Error("Ongeldige offertereferentie");
    return saved;
  }
  async update<T extends Table>(t: T, id: string, patch: Partial<Tables[T]>) {
    const row = this.check(await this.sb.from(t).update(patch as Record<string, unknown>)
      .eq("workspace_id", this.ws).eq("id", id).select("id").maybeSingle());
    if (!row) throw new Error(`Niet gevonden: ${t}/${id}`);
  }
  async remove(t: Table, id: string) {
    this.check(await this.sb.from(t).delete().eq("workspace_id", this.ws).eq("id", id));
  }
  async importTasks(tasks: ImportedTask[], projectId?: string) {
    if (projectId !== undefined && !projectId.trim()) throw new Error("Project niet gevonden");
    const rows = tasks.map((task) => ({ ...task, workspace_id: this.ws, ...(projectId !== undefined ? { project_id: projectId } : {}) }));
    const inserted = this.check(await this.sb.from("tasks")
      .upsert(rows, { onConflict: "workspace_id,import_key", ignoreDuplicates: true }).select("id"));
    return inserted.length;
  }
  /** Eén RPC = één transactie; RLS en lidmaatschap worden in de database gecontroleerd. */
  async importProspects(rows: ImportedProspect[]) {
    return this.check(await this.sb.rpc("import_prospects", { p_workspace: this.ws, p_rows: rows })) as ProspectImportResult;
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
  async logContactMoment(m: ContactMoment) {
    if (m.deal) {
      // Eén RPC = één transactie; de werkruimte volgt in de database uit de deal (RLS + lidcontrole).
      const r = this.check(await this.sb.rpc("log_contact_moment", {
        p_deal: m.deal.id, p_ref: m.ref, p_channel: m.channel, p_direction: m.direction, p_note: m.note, p_replied: m.replied,
        p_stage: m.deal.stage, p_next_action: m.deal.nextAction, p_next_date: m.deal.nextActionDate,
      })) as { herhaald: boolean };
      return { herhaald: !!r.herhaald };
    }
    const rows = this.check(await this.sb.from("touchpoints").upsert({
      workspace_id: this.ws, contact_id: m.contactId, client_ref: m.ref, channel: m.channel, direction: m.direction, note: m.note, replied: m.replied,
    }, { onConflict: "workspace_id,client_ref", ignoreDuplicates: true }).select("id"));
    return { herhaald: rows.length === 0 };
  }
  async listIntakeRuns(limit = 14) {
    return this.check(await this.sb.from("intake_runs")
      .select("id, at, dag, ontvangen, nieuw, dubbel, limiet, overgeslagen, focus_bron, focus_wijk, focus_branche, bronproblemen, met_verslag")
      .eq("workspace_id", this.ws).order("at", { ascending: false }).limit(limit)) as IntakeRun[];
  }
  async listRoutine() {
    return this.check(await this.sb.from("routine_checks").select("date, done").eq("workspace_id", this.ws)) as { date: string; done: boolean }[];
  }
  async setRoutine(date: string, done: boolean) {
    this.check(await this.sb.from("routine_checks").upsert({ workspace_id: this.ws, date, done }));
  }
}
