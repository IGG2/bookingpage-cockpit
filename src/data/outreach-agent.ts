import "server-only";
import { getRepo } from "@/data";
import { isDemo } from "@/lib/env";
import { createServerSupabase, getWorkspaceId } from "@/lib/supabase/server";
import { canPitchBooking } from "@/lib/booking-pitch";
import { PITCH_ACCEPTED, PITCH_DELIVERED, type PitchDelivery, type PitchEnrollment } from "@/lib/sales";
import { dealOutreachHold, leadTemperature } from "@/lib/sales-command";
import type { DashboardData } from "./service";
import { localDay } from "@/lib/today";
import { agentConfig, providerConfigured } from "@/integrations/whatsapp";

export const deliveryLabels: Record<string, string> = {
  processing: "Wordt verwerkt", accepted: "Door WhatsApp aangenomen", delivered: "Bezorgd",
  read: "Gelezen", failed: "Geweigerd", unknown: "Verzending onbevestigd", skipped: "Overgeslagen",
};
export async function loadPitchDeliveries(): Promise<PitchDelivery[]> {
  if (isDemo()) return [];
  const [ws, sb] = await Promise.all([getWorkspaceId(), createServerSupabase()]);
  const rows: PitchDelivery[] = [];
  let after: string | undefined;
  while (true) {
    let query = sb.from("outreach_deliveries").select("id,contact_id,deal_id,status,created_at,day,purpose,pitch_variant")
      .eq("workspace_id", ws).eq("purpose", "booking_pitch").in("status", ["delivered", "read"]).order("id").limit(500);
    if (after) query = query.gt("id", after);
    const { data, error } = await query;
    if (error) throw new Error("Kon de pitchresultaten niet laden.");
    rows.push(...data);
    if (data.length < 500) return rows;
    after = data[data.length - 1].id;
  }
}

export async function loadOutreachAgent(input?: Pick<DashboardData, "contacts" | "deals" | "touchpoints">, now = new Date()) {
  const { contacts, deals, touchpoints: touches } = input ?? await getAgentLeads();
  const contacted = new Set(touches.filter((t) => t.direction === "uit").map((t) => t.contact_id));
  const index = new Map(contacts.map((contact) => [contact.id, contact]));
  const today = localDay(now);
  const open = deals.filter((deal) => deal.stage !== "gewonnen" && deal.stage !== "verloren");
  const leads = open.map((deal) => {
    const contact = index.get(deal.contact_id);
    const temperature=leadTemperature({...deal,contact_priority:contact?.priority??null,contact_phase:contact?.source_phase??null},touches);
    const hold=dealOutreachHold(deal,touches);
    return {
      id: deal.id, contactId: deal.contact_id, name: contact?.name ?? "Onbekend",
      phone: deal.outreach_channel && deal.outreach_channel !== "whatsapp" || contact?.whatsapp_ok === false ? null : contact?.phone_e164 ?? null,
      next: deal.next_action, due: deal.next_action_date, warm: temperature==="warm", temperature, hold, industry: contact?.industry ?? null,
      pitchCandidate: !hold && canPitchBooking(deal, contact, contacted.has(deal.contact_id)),
      qualified: Boolean(contact?.pitch?.trim() && contact.source_url), pitch: contact?.pitch ?? null,
    };
  }).sort((a,b) => Number(b.warm)-Number(a.warm) || (a.due ?? "9999").localeCompare(b.due ?? "9999") || a.name.localeCompare(b.name, "nl"));

  const base = { leads, today, repliesToday: touches.filter((t) => t.direction === "in" && t.channel === "whatsapp" && localDay(new Date(t.at)) === today).length, pitchReady: 0, ready: false, automatic: false, enrollments: [] as PitchEnrollment[], deliveries: [] as PitchDelivery[], stopped: new Set<string>(), blocked: new Set<string>() };
  if (isDemo()) return base;
  const ws = await getWorkspaceId();
  const sb = await createServerSupabase();
  const results = await Promise.all([
    sb.from("outreach_agent_settings").select("automatic").eq("workspace_id", ws).maybeSingle(),
    sb.from("outreach_enrollments").select("contact_id,deal_id,starts_on,phone,enrolled_at,paused,consent,consent_on,purpose").eq("workspace_id", ws),
    sb.from("outreach_deliveries").select("id,contact_id,deal_id,status,created_at,day,purpose,pitch_variant").eq("workspace_id", ws).order("created_at", { ascending: false }).limit(100),
    sb.from("outreach_optouts").select("phone").eq("workspace_id", ws),
    sb.rpc("outreach_pitch_ready", { p_workspace: ws }),
  ]);
  if (results.some(({error}) => error)) throw new Error("Kon de opvolgwachtrij niet laden.");
  const [settings, enrollments, deliveries, optouts, pitch] = results;
  const blocked = new Set((optouts.data ?? []).map((entry) => entry.phone as string));
  const lastResponse = new Map<string, number>();
  for (const t of touches) {
    if (t.direction !== "in" && !t.replied) continue;
    lastResponse.set(t.contact_id, Math.max(Date.parse(t.at), lastResponse.get(t.contact_id) ?? 0));
  }
  const stopped = new Set((enrollments.data ?? []).filter((item) => (lastResponse.get(item.contact_id) ?? 0) >= Date.parse(item.enrolled_at)).map((item) => item.contact_id));
  const config = agentConfig();
  return {
    ...base, ready: config?.workspace === ws && providerConfigured(config),
    automatic: settings.data?.automatic === true,
    pitchReady: Number(pitch.data ?? 0),
    enrollments: enrollments.data ?? [], deliveries: deliveries.data ?? [], stopped, blocked,
  };
}

async function getAgentLeads() {
  const repo = await getRepo();
  const [contacts, deals, touchpoints] = await Promise.all([repo.list("contacts"), repo.list("deals"), repo.list("touchpoints")]);
  return { contacts, deals, touchpoints };
}

export function agentDaySummary(data: Awaited<ReturnType<typeof loadOutreachAgent>>) {
  const today = data.deliveries.filter((delivery) => delivery.purpose === "booking_pitch" && delivery.day === data.today);
  return {
    accepted: today.filter((delivery) => PITCH_ACCEPTED.has(delivery.status)).length,
    delivered: today.filter((delivery) => PITCH_DELIVERED.has(delivery.status)).length,
    replies: data.repliesToday,
  };
}
