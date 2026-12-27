import type { ProspectRow } from "@/lib/prospects";
import type { Channel, Contact, CustomerAppointment, Deal, DealStage, FxRate, Goal, IntakeRun, Note, Payment, Project, RoutineCheck, Subscription, Task, Touchpoint } from "@/lib/types";

export type Tables = {
  contacts: Contact; deals: Deal; touchpoints: Touchpoint; projects: Project; payments: Payment;
  subscriptions: Subscription; fx_rates: FxRate & { id: string }; goals: Goal; notes: Note; tasks: Task; customer_appointments: CustomerAppointment;
};
export type Table = keyof Tables;
export type RowMatch<T extends Table> = {
  column: Extract<keyof Tables[T], "id" | "contact_id" | "deal_id" | "project_id">;
  values: readonly string[];
};
export type NewRow<T extends Table> = Omit<Partial<Tables[T]>, "id">;
export type IntakeKeyInfo = { id: string; label: string; key_prefix: string; created_at: string; revoked_at: string | null; last_used_at: string | null };
export type ImportedProspect = Omit<ProspectRow, "row">;
export type ProspectImportResult = { inserted: number; existing: number };
export type ImportedTask = Pick<Task, "title" | "workstream" | "status" | "priority" | "due_date" | "next_step" | "source_url"> & { import_key: string };

/** Contactmoment; met dealId ook fase en vervolgactie (alles of niets). ref maakt het idempotent. */
export type ContactMoment = {
  ref: string; contactId: string; channel: Channel; direction: "in" | "uit"; note: string | null; replied: boolean;
  deal?: { id: string; stage: DealStage; nextAction: string; nextActionDate: string };
};

/** Opslag-interface; zelfde contract voor Supabase en de in-memory demo. */
export interface Repo {
  list<T extends Table>(table: T, match?: RowMatch<T>): Promise<Tables[T][]>;
  listCustomerAppointments(contactId: string): Promise<{ appointments: CustomerAppointment[]; available: boolean }>;
  setCustomerAppointmentStatus(contactId: string, appointmentId: string, status: CustomerAppointment["status"]): Promise<boolean>;
  insert<T extends Table>(table: T, row: NewRow<T>): Promise<Tables[T]>;
  saveBookingQuoteNote(note: Pick<Note, "id" | "contact_id" | "body">): Promise<Note>;
  update<T extends Table>(table: T, id: string, patch: Partial<Tables[T]>): Promise<void>;
  remove(table: Table, id: string): Promise<void>;
  /** Idempotente batch; optionele projectbinding wordt server-side en door de samengestelde FK gecontroleerd. */
  importTasks(tasks: ImportedTask[], projectId?: string): Promise<number>;
  /** Atomair: alle nieuwe contacten + deals of niets. Bestaande (nummer/bron-ID) worden alleen aangevuld. */
  importProspects(rows: ImportedProspect[]): Promise<ProspectImportResult>;
  /** Intakesleutels van deze werkruimte, zonder hash. */
  listIntakeKeys(): Promise<IntakeKeyInfo[]>;
  /** Trekt de actieve sleutel in en bewaart de hash van de nieuwe (max. één actief). */
  createIntakeKey(key: { hash: string; prefix: string; label: string }): Promise<void>;
  revokeIntakeKey(id: string): Promise<void>;
  listRoutine(): Promise<RoutineCheck[]>;
  /** Eén transactie: contactmoment + fase + vervolgactie. Dezelfde ref nogmaals = niets opnieuw (herhaald: true). */
  logContactMoment(m: ContactMoment): Promise<{ herhaald: boolean }>;
  /** Laatste runs van de dagelijkse intake (nieuwste eerst). */
  listIntakeRuns(limit?: number): Promise<IntakeRun[]>;
  setRoutine(date: string, done: boolean): Promise<void>;
}
