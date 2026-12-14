import "server-only";
import { getRepo } from "@/data";
import { isDemo } from "@/lib/env";
import { createServerSupabase, getWorkspaceId } from "@/lib/supabase/server";
import { canPitchBooking, type OutreachPurpose } from "@/lib/booking-pitch";
import { localDay } from "@/lib/today";
import { agentConfig, providerConfigured } from "@/integrations/whatsapp";

export const deliveryLabels: Record<string, string> = {
  processing: "Wordt verwerkt", accepted: "Door WhatsApp aangenomen", delivered: "Bezorgd",
  read: "Gelezen", failed: "Geweigerd", unknown: "Verzending onbevestigd", skipped: "Overgeslagen",
};
export type Enrollment = {
  contact_id: string; deal_id: string; starts_on: string; phone: string;
  enrolled_at: string; paused: boolean; consent: string; purpose: OutreachPurpose;
};
type Delivery = { id: string; contact_id: string; status: string; created_at: string; day: string; purpose: OutreachPurpose };

export async function loadOutreachAgent() {
  const repo = await getRepo();
  const [contacts, deals, touches] = await Promise.all([repo.list("contacts"), repo.list("deals"), repo.list("touchpoints")]);
  const contacted = new Set(touches.filter((t) => t.direction === "uit").map((t) => t.contact_id));
  const index = new Map(contacts.map((contact) => [contact.id, contact]));
  const today = localDay(new Date());
  const open = deals.filter((deal) => deal.stage !== "gewonnen" && deal.stage !== "verloren");
  const warm = (stage: string) => ["gesprek", "demo", "offerte"].includes(stage);
  const leads = open.map((deal) => {
    const contact = index.get(deal.contact_id);
    return {
      id: deal.id, contactId: deal.contact_id, name: contact?.name ?? "Onbekend",
      phone: deal.outreach_channel && deal.outreach_channel !== "whatsapp" || contact?.whatsapp_ok === false ? null : contact?.phone_e164 ?? null,
      next: deal.next_action, due: deal.next_action_date, warm: warm(deal.stage), industry: contact?.industry ?? null,
      pitchCandidate: canPitchBooking(deal, contact, contacted.has(deal.contact_id)),
    };
  }).sort((a,b) => Number(b.warm)-Number(a.warm) || (a.due ?? "9999").localeCompare(b.due ?? "9999") || a.name.localeCompare(b.name, "nl"));

  const base = { leads, today, pitchReady: 0, ready: false, automatic: false, enrollments: [] as Enrollment[], deliveries: [] as Delivery[], stopped: new Set<string>(), blocked: new Set<string>() };
  if (isDemo()) return base;
  const ws = await getWorkspaceId();
  const sb = await createServerSupabase();
  const results = await Promise.all([
    sb.from("outreach_agent_settings").select("automatic").eq("workspace_id", ws).maybeSingle(),
    sb.from("outreach_enrollments").select("contact_id,deal_id,starts_on,phone,enrolled_at,paused,consent,purpose").eq("workspace_id", ws),
    sb.from("outreach_deliveries").select("id,contact_id,status,created_at,day,purpose").eq("workspace_id", ws).order("created_at", { ascending: false }).limit(100),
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
