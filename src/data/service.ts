import { normalizePhone } from "@/lib/phone";
import { classifyProspects, type ParsedProspects } from "@/lib/prospects";
import { classifySystems, type ParsedSystems } from "@/lib/system-prospects";
import { dealMoney } from "@/lib/deal-money";
import { latestRate } from "@/lib/money";
import { reminderState } from "@/lib/reminders";
import { localDay } from "@/lib/today";
import type { DealStage } from "@/lib/types";
import type { Repo } from "./repo";
import { QuickAddLeadInput, TouchpointInput, type QuickAddLead, type TouchpointIn } from "./schemas";

export class DuplicateContactError extends Error {
  constructor(public contactName: string) { super(`Dit nummer hoort al bij ${contactName}.`); }
}

/** Contact met hetzelfde (genormaliseerde) nummer in deze werkruimte, of undefined. */
export async function findContactByPhone(repo: Repo, phone: string | null | undefined) {
  const e164 = normalizePhone(phone);
  if (!e164) return undefined;
  return (await repo.list("contacts")).find((c) => (c.phone_e164 ?? normalizePhone(c.phone)) === e164);
}

/** Lead in één keer: contact + deal met eerste stap vandaag. Een bekend nummer maakt geen dubbel contact. */
export async function quickAddLead(repo: Repo, input: QuickAddLead, now = new Date()) {
  const v = QuickAddLeadInput.parse(input);
  const same = await findContactByPhone(repo, v.phone);
  if (same) throw new DuplicateContactError(same.name);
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
  // Eerste uitgaande bericht: Nieuw/Prospects → Benaderd. Een reactie op een benaderde prospect: → Gesprek.
  if (v.direction === "uit" && (deal.stage === "nieuw" || deal.stage === "prospect")) patch.stage = "benaderd";
  if (v.direction === "in" && deal.stage === "benaderd") patch.stage = "gesprek";
  if (v.nextActionDate) patch.next_action_date = v.nextActionDate;
  if (Object.keys(patch).length) await repo.update("deals", deal.id, patch);
}

/** Fase wijzigen; 'gewonnen' maakt (eenmalig) een project aan. */
export async function moveDeal(repo: Repo, id: string, stage: DealStage) {
  await repo.update("deals", id, { stage }); // won_at volgt via database-trigger (en MemoryRepo)
  if (stage !== "gewonnen") return;
  if ((await repo.list("projects")).some((p) => p.deal_id === id)) return;
  const deal = (await repo.list("deals")).find((d) => d.id === id)!;
  const contact = (await repo.list("contacts")).find((c) => c.id === deal.contact_id);
  await repo.insert("projects", { deal_id: id, name: contact?.name ?? "Nieuw project", type: deal.service, stage: "intake" });
}

export async function getDashboardData(repo: Repo, now = new Date()) {
  const [contacts, deals, touchpoints, projects, payments, subs, rates, goals, notes, routine] = await Promise.all([
    repo.list("contacts"), repo.list("deals"), repo.list("touchpoints"), repo.list("projects"), repo.list("payments"),
    repo.list("subscriptions"), repo.list("fx_rates"), repo.list("goals"), repo.list("notes"), repo.listRoutine(),
  ]);
  const byId = new Map(contacts.map((c) => [c.id, c]));
  const lastOut = new Map<string, string>();
  for (const t of touchpoints) if (t.direction === "uit" && (!lastOut.has(t.contact_id) || t.at > lastOut.get(t.contact_id)!)) lastOut.set(t.contact_id, t.at);
  const touchesBy = new Map<string, typeof touchpoints>();
  for (const t of touchpoints) touchesBy.set(t.contact_id, [...(touchesBy.get(t.contact_id) ?? []), t]);
  const rate = latestRate(rates, now);
  return {
    contacts,
    deals: deals.map((d) => {
      const c = byId.get(d.contact_id);
      return {
        ...d, contact_name: c?.name ?? "Onbekend", last_touch_at: lastOut.get(d.contact_id) ?? null,
        contact_phone_e164: c?.phone_e164 ?? normalizePhone(c?.phone), contact_priority: c?.priority ?? null,
        contact_pitch: c?.pitch ?? null, contact_phase: c?.source_phase ?? null,
        contact_email: c?.email ?? null, contact_whatsapp_ok: c?.whatsapp_ok ?? null,
        contact_instagram: c?.instagram ?? null, contact_website: c?.website ?? null,
        contact_source_url: c?.source_url ?? null, contact_source_checked_on: c?.source_checked_on ?? null,
        contact_origin: c?.origin ?? null, contact_location: c?.location ?? null,
        contact_booking_system: c?.booking_system ?? null, contact_booking_system_name: c?.booking_system_name ?? null, contact_booking_system_note: c?.booking_system_note ?? null,
        /** Kanaal van het laatste uitgaande contactmoment (voor "Benaderd via …"). */
        contact_last_out_channel: [...(touchesBy.get(d.contact_id) ?? [])].filter((t) => t.direction === "uit").sort((a, b) => b.at.localeCompare(a.at))[0]?.channel ?? null,
        wait: reminderState(d.stage, touchesBy.get(d.contact_id) ?? [], now),
        money: dealMoney(d, payments, projects, rate),
      };
    }),
    touchpoints, projects, payments, subs, rates, goals, notes, routine, touchpointCount: touchpoints.length,
  };
}
export type DashboardData = Awaited<ReturnType<typeof getDashboardData>>;

/** Voorvertoning: nieuw / bestaand / ongeldig ten opzichte van de contacten in deze werkruimte. */
export async function previewProspects(repo: Repo, parsed: ParsedProspects) {
  return classifyProspects(parsed, await repo.list("contacts"));
}

/** Importeert alle geldige rijen in één atomaire stap; ongeldige rijen worden overgeslagen. */
export async function importProspects(repo: Repo, parsed: ParsedProspects) {
  const rows = parsed.rows.map((r) => {
    const { row, ...rest } = r;
    void row;
    return rest;
  });
  const result = rows.length ? await repo.importProspects(rows) : { inserted: 0, existing: 0 };
  return { ...result, invalid: parsed.invalid.length };
}

/** Voorvertoning van het tabblad "Salons met boekingssysteem": niets wordt opgeslagen. */
export async function previewSystemProspects(repo: Repo, parsed: ParsedSystems) {
  return classifySystems(parsed, await repo.list("contacts"));
}

/** Importeert alle geldige salonrijen in één atomaire stap; bestaande contacten krijgen alleen ontbrekende systeemgegevens. */
export async function importSystemProspects(repo: Repo, parsed: ParsedSystems) {
  const rows = parsed.rows.map((r) => {
    const { row, ...rest } = r;
    void row;
    return rest;
  });
  const result = rows.length ? await repo.importSystemProspects(rows) : { inserted: 0, existing: 0 };
  return { ...result, invalid: parsed.invalid.length };
}
