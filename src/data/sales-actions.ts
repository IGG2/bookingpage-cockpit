"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { SALES_OUTCOMES, OPEN_SALES_STAGES } from "@/lib/sales";
import { localDay } from "@/lib/today";
import { getRepo } from "./index";

type SaveState = { message: string; error?: boolean };
const safeUrl = z.preprocess((value) => (typeof value === "string" ? value.trim() || null : value),
  z.url({ protocol: /^https?$/ }).max(600).nullable());
const optionalDate = z.preprocess((value) => value === "" ? null : value, z.iso.date().nullable());
const refresh = () => revalidatePath("/", "layout");

export async function saveSalesQualification(_: SaveState, form: FormData): Promise<SaveState> {
  const parsed = z.object({ id: z.uuid(), pitch: z.string().trim().min(4).max(400), source_url: safeUrl })
    .safeParse({ id: form.get("contact"), pitch: form.get("pitch"), source_url: form.get("source_url") });
  if (!parsed.success || !parsed.data.source_url) return { message: "Vul een concreet aanhaakpunt en een geldige bronlink in.", error: true };
  try {
    const { id, ...data } = parsed.data;
    await (await getRepo()).update("contacts", id, { ...data, source_checked_on: localDay(new Date()) });
    refresh();
    return { message: "Aanhaakpunt en bron opgeslagen." };
  } catch {
    return { message: "Aanhaakpunt opslaan mislukt.", error: true };
  }
}

export async function saveSalesResponse(_: SaveState, form: FormData): Promise<SaveState> {
  const parsed = z.object({ id: z.uuid(), outcome: z.enum(SALES_OUTCOMES).nullable() })
    .safeParse({ id: form.get("touchpoint"), outcome: form.get("outcome") || null });
  if (!parsed.success) return { message: "Kies een geldige reactie.", error: true };
  try {
    const repo = await getRepo();
    const t = (await repo.list("touchpoints")).find((touch) => touch.id === parsed.data.id && touch.direction === "in");
    if (!t) return { message: "Deze inkomende reactie is niet meer beschikbaar.", error: true };
    await repo.update("touchpoints", t.id, { sales_outcome: parsed.data.outcome });
    refresh();
    return { message: "Reactie bijgewerkt." };
  } catch {
    return { message: "Reactie opslaan mislukt.", error: true };
  }
}

export async function saveSalesMilestones(_: SaveState, form: FormData): Promise<SaveState> {
  const parsed = z.object({ id: z.uuid(), demo_url: safeUrl, quote_url: safeUrl, demo_booked_on: optionalDate, demo_sent_on: optionalDate })
    .safeParse({ id: form.get("deal"), demo_url: form.get("demo_url"), quote_url: form.get("quote_url"),
      demo_booked_on: form.get("demo_booked_on"), demo_sent_on: form.get("demo_sent_on") });
  if (!parsed.success) return { message: "Controleer de datums en gebruik links die beginnen met https:// of http://.", error: true };
  try {
    const repo = await getRepo();
    const { id, ...data } = parsed.data;
    const deal = (await repo.list("deals")).find((d) => d.id === id);
    if (!deal) return { message: "Deze deal is niet meer beschikbaar.", error: true };
    const markDemo = form.get("mark_demo") === "on" && (data.demo_sent_on || data.demo_booked_on)
      && OPEN_SALES_STAGES.has(deal.stage) && !["demo", "offerte"].includes(deal.stage);
    await repo.update("deals", id, { ...data, ...(markDemo ? { stage: "demo" } : {}) });
    refresh();
    return { message: "Demo en offerte bijgewerkt." };
  } catch {
    return { message: "Demo en offerte opslaan mislukt.", error: true };
  }
}
