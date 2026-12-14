"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getRepo } from "@/data";
import { isDemo } from "@/lib/env";
import { createServerSupabase, getWorkspaceId } from "@/lib/supabase/server";
import { agentConfig, providerConfigured } from "@/integrations/whatsapp";
import { canPitchBooking } from "@/lib/booking-pitch";
import { localDay } from "@/lib/today";

export type AgentFeedback = { message: string; error?: boolean };

export async function enrollOutreach(_: AgentFeedback, form: FormData): Promise<AgentFeedback> {
  const parsed = z.object({ dealId: z.uuid(), consent: z.string().trim().min(5).max(500), date: z.iso.date(), purpose: z.enum(["followup","booking_pitch"]).default("followup") }).safeParse({
    dealId: form.get("deal"), date: form.get("date"), consent: form.get("consent"), purpose: form.get("purpose") ?? undefined,
  });
  if (!parsed.success || form.get("permission") !== "on") return { message: "Kies een lead en leg diens toestemming voor WhatsApp-opvolging vast.", error: true };
  if (parsed.data.date < localDay(new Date())) return { message: "Kies vandaag of een latere startdatum.", error: true };
  if (isDemo()) return { message: "De demomodus bewaart geen opvolgingen.", error: true };
  const repo = await getRepo();
  const [contacts, deals, workspace] = await Promise.all([repo.list("contacts"),repo.list("deals"),getWorkspaceId()]);
  const d = deals.find((deal) => deal.id === parsed.data.dealId);
  const contact = contacts.find((c) => c.id === d?.contact_id);
  const phone = contact?.phone_e164;
  if (!d || d.stage === "gewonnen" || d.stage === "verloren" || !phone || contact.whatsapp_ok === false || (d.outreach_channel && d.outreach_channel !== "whatsapp")) {
    return { message: "Kies een open deal met een beschikbaar WhatsApp-nummer en WhatsApp als contactkanaal.", error: true };
  }

  if (parsed.data.purpose === "booking_pitch") {
    const contacted = (await repo.list("touchpoints")).some((t) => t.contact_id === contact.id && t.direction === "uit");
    if (!canPitchBooking(d, contact, contacted)) return { message: "Kies een geschikte prospect voor een eerste boekingssysteempitch.", error: true };
  }

  const sb = await createServerSupabase();
  const stop = await sb.from("outreach_optouts").select("phone").eq("workspace_id",workspace).eq("phone",phone).maybeSingle();
  if (stop.error || stop.data) return { message: stop.data ? "Dit nummer heeft zich afgemeld." : "De afmeldstatus kon niet worden gecontroleerd.", error: true };
  const { error } = await sb.from("outreach_enrollments").upsert({
    workspace_id: workspace, deal_id: d.id, contact_id: contact.id, phone, starts_on: parsed.data.date,
    consent: parsed.data.consent, purpose: parsed.data.purpose, enrolled_at: new Date().toISOString(), paused: false,
  }, { onConflict: "workspace_id,contact_id" });
  if (error) return { message: "Opslaan mislukt. Probeer het opnieuw.", error: true };
  revalidatePath("/outreach/agent");
  return { message: parsed.data.purpose === "booking_pitch" ? "Boekingssysteempitch ingepland." : "Opvolging ingepland." };
}

export async function pauseOutreach(form: FormData) {
  const contact = z.uuid().safeParse(form.get("contact"));
  if (!contact.success || isDemo()) return;
  const sb = await createServerSupabase();
  const ws = await getWorkspaceId();
  const { error } = await sb.from("outreach_enrollments").update({ paused: true }).eq("workspace_id", ws).eq("contact_id", contact.data);
  if (error) throw new Error("Pauzeren mislukt.");
  revalidatePath("/outreach/agent");
}

export async function setAutomatic(form: FormData) {
  if (isDemo()) return;
  const ws = await getWorkspaceId();
  const config = agentConfig();
  const automatic = form.get("enabled") === "yes";
  if (automatic && (config?.workspace !== ws || !providerConfigured(config))) return;
  const sb = await createServerSupabase();
  const { error } = await sb.from("outreach_agent_settings").upsert({ workspace_id: ws, automatic });
  if (error) throw new Error("Verzendinstelling opslaan mislukt.");
  revalidatePath("/outreach/agent");
}
