import type { CustomerAppointment, IntakeRun, RoutineCheck } from "@/lib/types";
import type { IntakeReport } from "@/lib/intake";
import { canonicalWebsite, igHandle, websiteKey, INTAKE_DAILY_LIMIT, type IntakeItemIn, type IntakeResult } from "@/lib/intake";
import { normalizePhone } from "@/lib/phone";
import { localDay } from "@/lib/today";
import type { ContactMoment, ImportedProspect, ImportedTask, IntakeKeyInfo, NewRow, ProspectImportResult, Repo, RowMatch, Table, Tables } from "./repo";

const DEFAULTS: { [T in Table]: Partial<Tables[T]> } = {
  contacts: { company: null, industry: null, phone: null, email: null, instagram: null, source_channel: null, phone_e164: null, source_id: null, priority: null, pitch: null, source_status: null, source_phase: null, source_note: null, location: null, website: null, whatsapp_ok: null, source_url: null, source_checked_on: null, origin: null, booking_system: null, booking_system_name: null },
  deals: { service: null, value_cents: 0, currency: "SRD", stage: "nieuw", probability: 20, next_action: null, next_action_date: null, expected_close: null, won_at: null, outreach_channel: null, outreach_note: null },
  touchpoints: { note: null, replied: false, deal_id: null, client_ref: null },
  projects: { deal_id: null, type: null, stage: "intake", deadline: null, github_repo: null, vercel_project: null, live_url: null },
  payments: { project_id: null, deal_id: null },
  subscriptions: { contact_id: null, project_id: null, status: "actief" },
  fx_rates: {},
  goals: { current: 0 },
  notes: { contact_id: null },
  customer_appointments: { scheduled_time: null, status: "gepland", note: null },
  tasks: { project_id: null, status: "te_doen", priority: "normaal", due_date: null, next_step: null, source_url: null, import_key: null },
};
const STAMP: Partial<Record<Table, "created_at" | "at">> = { contacts: "created_at", deals: "created_at", projects: "created_at", goals: "created_at", notes: "created_at", tasks: "created_at", customer_appointments: "created_at", touchpoints: "at" };

type StoredKey = IntakeKeyInfo & { key_hash: string };
type Store = { [T in Table]: Tables[T][] } & { routine: RoutineCheck[]; intake_keys: StoredKey[]; intake_runs: (IntakeRun & { key_id: string })[] };
export const emptyStore = (): Store => ({ contacts: [], deals: [], touchpoints: [], projects: [], payments: [], subscriptions: [], fx_rates: [], goals: [], notes: [], tasks: [], customer_appointments: [], routine: [], intake_keys: [], intake_runs: [] });

/** In-memory opslag voor demo-modus en tests. */
export class MemoryRepo implements Repo {
  constructor(public store: Store = emptyStore()) {}

  async list<T extends Table>(t: T, match?: RowMatch<T>) {
    const rows = this.store[t] as Tables[T][];
    const ids = new Set(match?.values);
    return structuredClone(match ? rows.filter(row => ids.has(String(row[match.column]))) : rows);
  }

  async listCustomerAppointments(contactId: string) {
    return { appointments: await this.list("customer_appointments", { column: "contact_id", values: [contactId] }), available: true };
  }

  async setCustomerAppointmentStatus(contactId: string, appointmentId: string, status: CustomerAppointment["status"]) {
    const a = this.store.customer_appointments.find(row => row.id === appointmentId && row.contact_id === contactId);
    if (!a) return false;
    a.status = status;
    return true;
  }

  async insert<T extends Table>(t: T, row: NewRow<T>) {
    return this.insertWithId(t, row, crypto.randomUUID());
  }

  async saveBookingQuoteNote(note: Pick<Tables["notes"], "id" | "contact_id" | "body">) {
    const saved = this.store.notes.find(row => row.id === note.id);
    if (!saved) return this.insertWithId("notes", { contact_id: note.contact_id, body: note.body }, note.id);
    if (saved.contact_id !== note.contact_id || saved.body !== note.body) throw new Error("Ongeldige offertereferentie");
    return structuredClone(saved);
  }

  /** Alleen voor vaste synthetische fixtures; normale inserts behouden een willekeurig ID. */
  async insertFixture<T extends Table>(t: T, row: NewRow<T>, id: string) {
    if (this.store[t].some(r => r.id === id)) throw new Error("Dubbel fixture-ID");
    return this.insertWithId(t, row, id);
  }

  private async insertWithId<T extends Table>(t: T, row: NewRow<T>, id: string) {
    const stamp = STAMP[t];
    const now = new Date().toISOString();
    const full = { ...DEFAULTS[t], ...(stamp ? { [stamp]: now } : {}), ...(t === "tasks" ? { updated_at: now } : {}), ...row, id } as Tables[T];
    if (t === "customer_appointments" && !this.store.contacts.some(contact => contact.id === (full as CustomerAppointment).contact_id)) {
      throw new Error("Klant niet gevonden");
    }
    if (t === "contacts") this.contactRules(full as Tables["contacts"]);
    if (t === "deals") this.wonRule(full as Tables["deals"], null);
    (this.store[t] as Tables[T][]).push(full);
    return structuredClone(full);
  }

  async update<T extends Table>(t: T, id: string, patch: Partial<Tables[T]>) {
    const row = (this.store[t] as Tables[T][]).find((r) => (r as { id: string }).id === id);
    if (!row) throw new Error(`Niet gevonden: ${t}/${id}`);
    const before = t === "deals" ? (row as Tables["deals"]).stage : null;
    if (t === "contacts") {
      // Zoals de databasetrigger: phone_e164 volgt alleen een gewijzigd nummer en is niet zelf te zetten.
      const c = row as Tables["contacts"];
      const p = { ...(patch as Partial<Tables["contacts"]>) };
      const phoneChanged = "phone" in p && p.phone !== c.phone;
      p.phone_e164 = phoneChanged ? normalizePhone(p.phone) : c.phone_e164;
      this.contactRules({ ...c, ...p }, false);
      Object.assign(row, p);
    } else Object.assign(row, patch);
    if (t === "deals") this.wonRule(row as Tables["deals"], before);
    if (t === "tasks") (row as Tables["tasks"]).updated_at = new Date().toISOString();
  }

  async remove(t: Table, id: string) {
    (this.store[t] as { id: string }[]) = (this.store[t] as { id: string }[]).filter((r) => r.id !== id);
    if (t === "contacts") this.store.customer_appointments = this.store.customer_appointments.filter(row => row.contact_id !== id);
    if (t === "projects") {
      for (const task of this.store.tasks) {
        if (task.project_id === id) {
          task.project_id = null;
          task.updated_at = new Date().toISOString();
        }
      }
    }
  }

  async importTasks(tasks: ImportedTask[], projectId?: string) {
    if (projectId !== undefined && !this.store.projects.some(p => p.id === projectId)) throw new Error("Project niet gevonden");
    const known = new Set(this.store.tasks.map((task) => task.import_key));
    const now = new Date().toISOString();
    const inserts: Tables["tasks"][] = [];
    for (const task of tasks) {
      if (known.has(task.import_key)) continue;
      known.add(task.import_key);
      inserts.push({ ...task, id: crypto.randomUUID(), project_id: projectId ?? null, created_at: now, updated_at: now });
    }
    this.store.tasks.push(...inserts);
    return inserts.length;
  }

  /** Zelfde regels als de database: phone_e164 afgeleid van phone, nummer en bron-ID uniek. */
  private contactRules(c: Tables["contacts"], derive = true) {
    if (derive) c.phone_e164 = normalizePhone(c.phone);
    for (const o of this.store.contacts) {
      if (o.id === c.id) continue;
      if (c.phone_e164 && o.phone_e164 === c.phone_e164) throw new Error("duplicate key value violates unique constraint contacts_workspace_phone_key");
      if (c.source_id && o.source_id?.toUpperCase() === c.source_id.toUpperCase()) throw new Error("duplicate key value violates unique constraint contacts_workspace_source_id_key");
    }
  }

  /** Zelfde regel als de databasetrigger: won_at bij overgang naar gewonnen, weg bij teruggaan. */
  private wonRule(d: Tables["deals"], before: string | null) {
    // Zoals trigger deals_stage_changed_at: nieuw record → nu (tenzij meegegeven), faseovergang → nu.
    if (before === null) {
      d.stage_changed_at ??= d.created_at ?? new Date().toISOString();
      d.stage_since_estimated = d.stage !== "nieuw" && d.stage !== "prospect";
    } else if (before !== d.stage) {
      d.stage_changed_at = new Date().toISOString();
      d.stage_since_estimated = false;
    }
    if (d.stage !== "gewonnen") d.won_at = null;
    else if (before === null) d.won_at ??= new Date().toISOString(); // nieuw record: meegegeven moment blijft
    else if (before !== "gewonnen" || !d.won_at) d.won_at = new Date().toISOString();
  }

  async importProspects(rows: ImportedProspect[]): Promise<ProspectImportResult> {
    // Eerst alles plannen, dan pas muteren: atomair (alles of niets), net als de RPC.
    const contacts = this.store.contacts;
    const now = new Date().toISOString();
    const byPhone = new Map(contacts.filter((c) => c.phone_e164).map((c) => [c.phone_e164!, c]));
    const byId = new Map(contacts.filter((c) => c.source_id).map((c) => [c.source_id!.toUpperCase(), c]));
    const newContacts: Tables["contacts"][] = [];
    const newDeals: Tables["deals"][] = [];
    const fills: [Tables["contacts"], Partial<Tables["contacts"]>][] = [];
    let existing = 0;
    for (const r of rows) {
      const e164 = normalizePhone(r.phone);
      if (!e164 || e164 !== r.phone_e164) throw new Error(`Ongeldig nummer in importrij ${r.source_id ?? r.name}`);
      if (!r.name.trim()) throw new Error("Ongeldige importrij: naam ontbreekt");
      const sid = r.source_id?.trim() || null;
      const hit = byPhone.get(e164) ?? (sid ? byId.get(sid.toUpperCase()) : undefined);
      if (hit) {
        existing++;
        const fill: Partial<Tables["contacts"]> = {};
        for (const k of ["industry", "location", "priority", "pitch", "source_status", "source_phase", "source_note"] as const) {
          if (hit[k] == null && r[k] != null) (fill as Record<string, unknown>)[k] = r[k];
        }
        if (hit.source_id == null && sid && !byId.has(sid.toUpperCase())) { fill.source_id = sid; byId.set(sid.toUpperCase(), hit); }
        fills.push([hit, fill]);
        continue;
      }
      const c: Tables["contacts"] = {
        ...(DEFAULTS.contacts as Tables["contacts"]), id: crypto.randomUUID(), created_at: now, name: r.name.trim(), phone: r.phone, phone_e164: e164,
        source_channel: "whatsapp", source_id: sid, industry: r.industry, location: r.location, priority: r.priority, pitch: r.pitch,
        source_status: r.source_status, source_phase: r.source_phase, source_note: r.source_note,
      };
      byPhone.set(e164, c);
      if (sid) byId.set(sid.toUpperCase(), c);
      newContacts.push(c);
      newDeals.push({
        ...(DEFAULTS.deals as Tables["deals"]), id: crypto.randomUUID(), created_at: now, stage_changed_at: now, stage_since_estimated: r.stage !== "nieuw" && r.stage !== "prospect", contact_id: c.id, stage: r.stage,
        service: r.service, next_action: r.next_action, next_action_date: r.next_action_date,
      });
    }
    for (const [c, fill] of fills) Object.assign(c, fill);
    this.store.contacts.push(...newContacts);
    this.store.deals.push(...newDeals);
    return { inserted: newContacts.length, existing };
  }

  async listIntakeKeys(): Promise<IntakeKeyInfo[]> {
    return this.store.intake_keys.map(({ key_hash, ...k }) => { void key_hash; return { ...k }; }).sort((a, b) => b.created_at.localeCompare(a.created_at));
  }

  /** Atomair zoals rotate_intake_key: eerst alles controleren, dan pas de vorige intrekken en de nieuwe toevoegen. */
  async createIntakeKey(key: { hash: string; prefix: string; label: string }) {
    if (!/^[0-9a-f]{64}$/.test(key.hash) || !/^bpi_[A-Za-z0-9_-]{6}$/.test(key.prefix) || this.store.intake_keys.some((k) => k.key_hash === key.hash)) {
      throw new Error("Ongeldige sleutel; de huidige sleutel blijft actief");
    }
    const now = new Date().toISOString();
    for (const k of this.store.intake_keys) if (!k.revoked_at) k.revoked_at = now;
    this.store.intake_keys.push({ id: crypto.randomUUID(), label: key.label, key_prefix: key.prefix, key_hash: key.hash, created_at: now, revoked_at: null, last_used_at: null });
  }

  async revokeIntakeKey(id: string) {
    const k = this.store.intake_keys.find((x) => x.id === id);
    if (k && !k.revoked_at) k.revoked_at = new Date().toISOString();
  }

  /**
   * Demo/test-versie van de RPC intake_prospects: zelfde regels (sleutel, dubbel, daglimiet, fase Nieuw).
   * Synchroon na de sleutelcontrole, dus gelijktijdige verzoeken kunnen elkaar niet inhalen.
   */
  intakeByHash(hash: string, items: IntakeItemIn[], now = new Date(), report?: IntakeReport): IntakeResult | "unauthorized" | "invalid_batch" {
    const key = this.store.intake_keys.find((k) => k.key_hash === hash && !k.revoked_at);
    if (!key) return "unauthorized";
    // Lege lijst alleen als run mét verslag; zonder verslag is het de sleutelcontrole (legt niets vast).
    if (items.length > INTAKE_DAILY_LIMIT || (items.length === 0 && !report)) return "invalid_batch";
    const today = localDay(now);
    const used = this.store.contacts.filter((c) => c.origin === "intake" && localDay(new Date(c.created_at)) === today).length;
    let nieuw = 0, dubbel = 0, limiet = 0;
    for (const it of items) {
      const e164 = normalizePhone(it.contact.phone);
      const email = it.contact.email?.trim().toLowerCase() ?? null;
      const ig = igHandle(it.contact.instagram);
      const site = websiteKey(it.contact.website?.trim());
      const name = it.company.trim().toLowerCase();
      const dup = this.store.contacts.some((x) =>
        (e164 && x.phone_e164 === e164) || (email && x.email?.trim().toLowerCase() === email) || (ig && igHandle(x.instagram) === ig)
        || (site && websiteKey(x.website) === site) || x.name.trim().toLowerCase() === name);
      if (dup) { dubbel++; continue; }
      if (used + nieuw >= INTAKE_DAILY_LIMIT) { limiet++; continue; }
      const phone = it.contact.phone?.trim() || null;
      const wa = phone ? it.contact.whatsapp ?? false : null;
      const ts = now.toISOString();
      const c: Tables["contacts"] = {
        ...(DEFAULTS.contacts as Tables["contacts"]), id: crypto.randomUUID(), created_at: ts, name: it.company.trim(), industry: it.industry?.trim() || null,
        location: it.location.trim(), phone, phone_e164: e164, whatsapp_ok: wa, email, instagram: ig, website: canonicalWebsite(it.contact.website?.trim()),
        source_channel: wa ? "whatsapp" : email ? "mail" : phone ? "telefoon" : ig ? "instagram" : null,
        source_url: it.source_url.trim(), source_checked_on: it.source_checked_on, pitch: it.fit_reason.trim(), source_status: "Claude-intake", origin: "intake",
      };
      this.store.contacts.push(c);
      this.store.deals.push({
        ...(DEFAULTS.deals as Tables["deals"]), id: crypto.randomUUID(), created_at: ts, stage_changed_at: ts, stage_since_estimated: false, contact_id: c.id, stage: "nieuw",
        service: it.service_fit, next_action: "Kanaal en aanpak kiezen", next_action_date: today,
      });
      nieuw++;
    }
    key.last_used_at = now.toISOString();
    this.store.intake_runs.push({
      id: crypto.randomUUID(), key_id: key.id, at: now.toISOString(), dag: today, ontvangen: items.length, nieuw, dubbel, limiet,
      overgeslagen: report?.overgeslagen ?? null, focus_bron: report?.focus?.bron?.trim() ?? null, focus_wijk: report?.focus?.wijk?.trim() ?? null,
      focus_branche: report?.focus?.branche?.trim() ?? null, bronproblemen: (report?.bronproblemen ?? []).map((b) => ({ bron: b.bron.trim(), reden: b.reden })),
      met_verslag: !!report,
    });
    return { dag: today, ontvangen: items.length, nieuw, dubbel, limiet, resterend_vandaag: Math.max(0, INTAKE_DAILY_LIMIT - used - nieuw) };
  }

  async listRoutine() { return structuredClone(this.store.routine); }

  async listIntakeRuns(limit = 14): Promise<IntakeRun[]> {
    return [...this.store.intake_runs].sort((a, b) => b.at.localeCompare(a.at)).slice(0, limit)
      .map(({ key_id, ...r }) => { void key_id; return structuredClone(r); });
  }

  /** Zoals de RPC log_contact_moment: eerst alles controleren, dan in één keer muteren; dezelfde ref = niets opnieuw. */
  async logContactMoment(m: ContactMoment) {
    if (this.store.touchpoints.some((t) => t.client_ref === m.ref)) return { herhaald: true };
    const deal = m.deal ? this.store.deals.find((d) => d.id === m.deal!.id) : undefined;
    if (m.deal) {
      if (!deal || deal.contact_id !== m.contactId) throw new Error("forbidden");
      if (deal.stage === "gewonnen" || deal.stage === "verloren") throw new Error("deal_closed");
      if (m.deal.stage === "gewonnen" || m.deal.stage === "verloren" || m.deal.nextAction.trim().length < 2 || !m.deal.nextActionDate) throw new Error("invalid_input");
    } else if (!this.store.contacts.some((c) => c.id === m.contactId)) throw new Error("forbidden");
    this.store.touchpoints.push({
      id: crypto.randomUUID(), contact_id: m.contactId, deal_id: deal?.id ?? null, client_ref: m.ref, channel: m.channel,
      direction: m.direction, note: m.note?.trim() || null, replied: m.replied, at: new Date().toISOString(),
    });
    if (deal && m.deal) {
      const before = deal.stage;
      Object.assign(deal, { stage: m.deal.stage, next_action: m.deal.nextAction.trim(), next_action_date: m.deal.nextActionDate });
      this.wonRule(deal, before);
    }
    return { herhaald: false };
  }

  async setRoutine(date: string, done: boolean) {
    const r = this.store.routine.find((x) => x.date === date);
    if (r) r.done = done; else this.store.routine.push({ date, done });
  }
}
