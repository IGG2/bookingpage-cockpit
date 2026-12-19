import { normalizePhone } from "@/lib/phone";
import { classifyProspects, type ParsedProspects } from "@/lib/prospects";
import { dealMoney } from "@/lib/deal-money";
import { latestRate } from "@/lib/money";
import { reminderState } from "@/lib/reminders";
import { hasContactOptOut, latestTouch, leadTemperature, pendingReply, relevantTouches } from "@/lib/sales-command";
import { localDay } from "@/lib/today";
import type { DealStage } from "@/lib/types";
import type { Repo } from "./repo";
import { plusDays } from "@/lib/contact-moment";
import { ContactMomentInput, QuickAddLeadInput, type ContactMomentIn, type QuickAddLead } from "./schemas";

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
  const c = await repo.insert("contacts", { name: v.name, phone: v.phone, source_channel: v.channel, booking_system: v.activeSystems ? "heeft" : null });
  const d = await repo.insert("deals", { contact_id: c.id, stage: "nieuw", next_action: "Eerste bericht sturen", next_action_date: localDay(now) });
  return { dealId: d.id, contactId: c.id };
}

export class ContactMomentError extends Error {}

/**
 * Contactmoment vastleggen. Met een deal: contactmoment, bevestigde fase en gedateerde vervolgactie in één transactie
 * voor precies die deal. Dezelfde ref nogmaals (dubbele klik, retry) legt niets opnieuw vast.
 * Kanaalkeuze en contactinstructie van de deal blijven ongemoeid.
 */
export async function logContactMoment(repo: Repo, input: ContactMomentIn, now = new Date()) {
  const parsed = ContactMomentInput.safeParse(input);
  if (!parsed.success) throw new ContactMomentError(parsed.error.issues[0]?.message ?? "Controleer de invoer.");
  const v = parsed.data;
  if (v.dealId) {
    const today = localDay(now);
    if (v.nextActionDate! < today) throw new ContactMomentError("Kies vandaag of een latere datum voor de vervolgactie.");
    if (v.nextActionDate! > plusDays(today, 365)) throw new ContactMomentError("Kies een datum binnen een jaar.");
  }
  return repo.logContactMoment({
    ref: v.ref, contactId: v.contactId, channel: v.channel, direction: v.direction, note: v.note, replied: v.replied,
    deal: v.dealId ? { id: v.dealId, stage: v.stage!, nextAction: v.nextAction!, nextActionDate: v.nextActionDate! } : undefined,
  });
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
  const touchesBy = new Map<string, typeof touchpoints>();
  for (const t of touchpoints) {
    const history = touchesBy.get(t.contact_id) ?? [];
    history.push(t);
    touchesBy.set(t.contact_id, history);
  }
  const rate = latestRate(rates, now);
  return {
    contacts,
    deals: deals.map((d) => {
      const c = byId.get(d.contact_id);
      const contactHistory = touchesBy.get(d.contact_id) ?? [];
      const dealHistory = relevantTouches(d,contactHistory);
      const lastOutgoing = dealHistory.filter(t=>t.direction==="uit").sort((a,b)=>Date.parse(b.at)-Date.parse(a.at))[0];
      const temperature=leadTemperature({...d,contact_priority:c?.priority??null,contact_phase:c?.source_phase??null},contactHistory);
      const replyPending=pendingReply(d,contactHistory);
      return {
        ...d, contact_name: c?.name ?? "Onbekend", contact_industry: c?.industry ?? null,
        temperature, replyPending, optOut: hasContactOptOut(d.contact_id,contactHistory), last_touch_at: lastOutgoing?.at ?? null,
        contact_phone_e164: c?.phone_e164 ?? normalizePhone(c?.phone), contact_priority: c?.priority ?? null,
        contact_pitch: c?.pitch ?? null, contact_phase: c?.source_phase ?? null,
        contact_email: c?.email ?? null, contact_whatsapp_ok: c?.whatsapp_ok ?? null,
        contact_instagram: c?.instagram ?? null, contact_website: c?.website ?? null,
        contact_source_url: c?.source_url ?? null, contact_source_checked_on: c?.source_checked_on ?? null,
        contact_origin: c?.origin ?? null, contact_location: c?.location ?? null,
        contact_booking_system: c?.booking_system ?? null, contact_booking_system_name: c?.booking_system_name ?? null,
        /** Kanaal van het laatste uitgaande contactmoment (voor "Benaderd via …"). */
        contact_last_moment: latestTouch(d,dealHistory) ?? null,
        contact_last_out_channel: lastOutgoing?.channel ?? null,
        wait: temperature==="stop"||replyPending ? null : reminderState(d.stage, dealHistory, now),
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
