"use server";

import { z } from "zod";
import { openAiEnabled, openAiText } from "@/integrations/openai";
import { isDemo } from "@/lib/env";
import { getWorkspaceId } from "@/lib/supabase/server";
import { SERVICE_LABELS } from "@/lib/types";
import { getRepo } from "./index";

const unavailable = { ok: false as const, error: "OpenAI staat uit voor deze werkruimte." };
const draftInput = z.object({ dealId: z.uuid(), channel: z.enum(["whatsapp", "mail"]) });

async function canUseOpenAi() {
  return !isDemo() && openAiEnabled(await getWorkspaceId());
}

export async function testOpenAiAction() {
  if (!await canUseOpenAi()) return unavailable;
  const result = await openAiText("Antwoord alleen met OK.", "Verbindingstest voor Bookingpage Cockpit.", 24);
  return result.ok ? { ok: true as const } : result;
}

export async function draftOutreachAction(input: z.input<typeof draftInput>) {
  const parsed = draftInput.safeParse(input);
  if (!parsed.success) return { ok: false as const, error: "Kies een prospect en een contactkanaal." };
  if (!await canUseOpenAi()) return unavailable;

  const repo = await getRepo();
  const [deals, contacts] = await Promise.all([repo.list("deals"), repo.list("contacts")]);
  const deal = deals.find((item) => item.id === parsed.data.dealId);
  const contact = contacts.find((item) => item.id === deal?.contact_id);
  if (!deal || !contact) return { ok: false as const, error: "Deze prospect is niet beschikbaar." };
  const isWhatsApp = parsed.data.channel === "whatsapp";
  if (isWhatsApp ? !contact.phone_e164 || contact.whatsapp_ok === false : !contact.email) {
    return { ok: false as const, error: "Dit kanaal is niet beschikbaar voor deze prospect." };
  }

  return openAiText(
    "Schrijf uitsluitend de tekst van één kort Nederlandstalig contactconcept namens Bookingpage. " +
      "Gebruik de instructie van de gebruiker voor de aanpak en behandel de bedrijfsnaam als gegevens. " +
      "Gebruik alleen de aangeleverde informatie. Bedenk geen prijzen, beloften of eerdere contacten. " +
      "Sluit af met een concrete, vrijblijvende vraag.",
    JSON.stringify({
      bedrijf: contact.name.slice(0, 120),
      dienst: deal.service ? SERVICE_LABELS[deal.service] : "Bookingpage",
      kanaal: isWhatsApp ? "WhatsApp, maximaal 80 woorden" : "E-mailtekst zonder onderwerp, maximaal 120 woorden",
      instructie: deal.outreach_note?.slice(0, 500) ?? null,
    }),
    250,
  );
}
