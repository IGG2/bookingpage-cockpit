import { readBookingQuoteNote } from "@/lib/booking-quotes";
import type { Repo, RowMatch, Table, Tables } from "./repo";

/** Houd PostgREST-filter-URL's kort, ook bij veel deals of projecten per contact. */
export async function matchingRows<T extends Table>(repo: Repo, table: T, column: RowMatch<T>["column"], ids: string[]): Promise<Tables[T][]> {
  const rows: Tables[T][] = [];
  const batchSize = 64;
  for (let start = 0; start < ids.length; start += batchSize) {
    rows.push(...await repo.list(table, { column, values: ids.slice(start, start + batchSize) }));
  }
  return rows;
}

export async function loadCustomerDossier(repo: Repo, contactId: string) {
  const [contact] = await repo.list("contacts", { column: "id", values: [contactId] });
  if (!contact) return null;
  const contactMatch = { column: "contact_id", values: [contact.id] } as const;
  const [deals, touches, notes, calendar] = await Promise.all([
    repo.list("deals", contactMatch), repo.list("touchpoints", contactMatch),
    repo.list("notes", contactMatch), repo.listCustomerAppointments(contact.id),
  ]);
  const dealIds = deals.map(deal => deal.id);
  const dealKeys = new Set(dealIds);
  const [projects, dealPayments] = await Promise.all([
    matchingRows(repo, "projects", "deal_id", dealIds), matchingRows(repo, "payments", "deal_id", dealIds),
  ]);
  const projectIds = projects.map(project => project.id);
  const projectKeys = new Set(projectIds);
  const [tasks, projectPayments] = await Promise.all([
    matchingRows(repo, "tasks", "project_id", projectIds), matchingRows(repo, "payments", "project_id", projectIds),
  ]);

  const payments = Array.from(new Map([...dealPayments, ...projectPayments]
    .filter(p => (!p.deal_id || dealKeys.has(p.deal_id)) && (!p.project_id || projectKeys.has(p.project_id)))
    .map(p => [p.id, p])).values()).sort((a, b) => b.date.localeCompare(a.date));

  return {
    contact, deals: deals.sort((a, b) => b.created_at.localeCompare(a.created_at)),
    touchpoints: touches.filter(t => !t.deal_id || dealKeys.has(t.deal_id)).sort((a, b) => b.at.localeCompare(a.at)),
    drafts: notes.flatMap(note => {
      const draft = readBookingQuoteNote(note.body);
      return draft && dealKeys.has(draft.dealId) ? [{ ...draft, id: note.id, createdAt: note.created_at }] : [];
    }).sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
    projects: projects.sort((a, b) => b.created_at.localeCompare(a.created_at)),
    tasks: tasks.sort((a, b) => Number(a.status === "afgerond") - Number(b.status === "afgerond")
      || (a.due_date ?? "9999").localeCompare(b.due_date ?? "9999") || b.created_at.localeCompare(a.created_at)),
    payments, calendar,
  };
}
