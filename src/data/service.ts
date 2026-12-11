import { localDay } from "@/lib/today";
import type { DealStage } from "@/lib/types";
import type { Repo } from "./repo";
import { QuickAddLeadInput, TouchpointInput, type QuickAddLead, type TouchpointIn } from "./schemas";

/** Lead in één keer: contact + deal met eerste stap vandaag. */
export async function quickAddLead(repo: Repo, input: QuickAddLead, now = new Date()) {
  const v = QuickAddLeadInput.parse(input);
  const c = await repo.insert("contacts", { name: v.name, phone: v.phone, source_channel: v.channel });
  const d = await repo.insert("deals", { contact_id: c.id, stage: "nieuw", next_action: "Eerste bericht sturen", next_action_date: localDay(now) });
  return { dealId: d.id, contactId: c.id };
}

/** Contactmoment vastleggen; werkt de open deal van dit contact bij. */
export async function logTouchpoint(repo: Repo, input: TouchpointIn, now = new Date()) {
  const v = TouchpointInput.parse(input);
  await repo.insert("touchpoints", { contact_id: v.contactId, channel: v.channel, direction: v.direction, note: v.note, replied: v.replied ?? false, at: now.toISOString() });
  const deal = (await repo.list("deals"))
    .filter((d) => d.contact_id === v.contactId && d.stage !== "gewonnen" && d.stage !== "verloren")
    .sort((a, b) => b.created_at.localeCompare(a.created_at))[0];
  if (!deal) return;
  const patch: { stage?: DealStage; next_action_date?: string } = {};
  if (v.direction === "uit" && deal.stage === "nieuw") patch.stage = "benaderd";
  if (v.nextActionDate) patch.next_action_date = v.nextActionDate;
  if (Object.keys(patch).length) await repo.update("deals", deal.id, patch);
}

/** Fase wijzigen; 'gewonnen' maakt (eenmalig) een project aan. */
export async function moveDeal(repo: Repo, id: string, stage: DealStage) {
  await repo.update("deals", id, { stage });
  if (stage !== "gewonnen") return;
  if ((await repo.list("projects")).some((p) => p.deal_id === id)) return;
  const deal = (await repo.list("deals")).find((d) => d.id === id)!;
  const contact = (await repo.list("contacts")).find((c) => c.id === deal.contact_id);
  await repo.insert("projects", { deal_id: id, name: contact?.name ?? "Nieuw project", type: deal.service, stage: "intake" });
}

export async function getDashboardData(repo: Repo) {
  const [contacts, deals, touchpoints, projects, payments, subs, rates, goals, notes, routine] = await Promise.all([
    repo.list("contacts"), repo.list("deals"), repo.list("touchpoints"), repo.list("projects"), repo.list("payments"),
    repo.list("subscriptions"), repo.list("fx_rates"), repo.list("goals"), repo.list("notes"), repo.listRoutine(),
  ]);
  const name = new Map(contacts.map((c) => [c.id, c.name]));
  const lastOut = new Map<string, string>();
  for (const t of touchpoints) if (t.direction === "uit" && (!lastOut.has(t.contact_id) || t.at > lastOut.get(t.contact_id)!)) lastOut.set(t.contact_id, t.at);
  return {
    contacts,
    deals: deals.map((d) => ({ ...d, contact_name: name.get(d.contact_id) ?? "Onbekend", last_touch_at: lastOut.get(d.contact_id) ?? null })),
    touchpoints, projects, payments, subs, rates, goals, notes, routine, touchpointCount: touchpoints.length,
  };
}
export type DashboardData = Awaited<ReturnType<typeof getDashboardData>>;
