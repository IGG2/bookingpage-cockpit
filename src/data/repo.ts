import type { Contact, Deal, FxRate, Goal, Note, Payment, Project, RoutineCheck, Subscription, Touchpoint } from "@/lib/types";

export type Tables = {
  contacts: Contact; deals: Deal; touchpoints: Touchpoint; projects: Project; payments: Payment;
  subscriptions: Subscription; fx_rates: FxRate & { id: string }; goals: Goal; notes: Note;
};
export type Table = keyof Tables;
export type NewRow<T extends Table> = Omit<Partial<Tables[T]>, "id">;

/** Opslag-interface; zelfde contract voor Supabase en de in-memory demo. */
export interface Repo {
  list<T extends Table>(table: T): Promise<Tables[T][]>;
  insert<T extends Table>(table: T, row: NewRow<T>): Promise<Tables[T]>;
  update<T extends Table>(table: T, id: string, patch: Partial<Tables[T]>): Promise<void>;
  remove(table: Table, id: string): Promise<void>;
  listRoutine(): Promise<RoutineCheck[]>;
  setRoutine(date: string, done: boolean): Promise<void>;
}
