"use server";
import { revalidatePath } from "next/cache";
import { addDays, format, parseISO } from "date-fns";
import { localDay } from "@/lib/today";
import type { DealStage, SubscriptionStatus } from "@/lib/types";
import { getRepo } from "./index";
import { ContactSegmentPatch, DealPatch, FxRateInput, GoalInput, NoteInput, PaymentInput, ProjectInput, SubscriptionInput, TaskImportInput, TaskInput, TaskStatusInput, type QuickAddLead, type TaskIn, type TouchpointIn } from "./schemas";
import { newIntakeToken } from "./intake";
import { readProspectFile, readProspectWorkbook } from "./prospect-file";
import * as svc from "./service";
import { z } from "zod";

const done = () => revalidatePath("/", "layout");

export async function quickAddLeadAction(input: QuickAddLead) {
  const repo = await getRepo();
  const same = await svc.findContactByPhone(repo, input.phone);
  if (same) return { duplicate: same.name };
  const r = await svc.quickAddLead(repo, input);
  done();
  return r;
}

/** Voorvertoning van een Excel-prospectlijst (Prospects + Salons met boekingssysteem): niets wordt opgeslagen. */
export async function previewProspectsAction(fd: FormData) {
  const file = fd.get("file");
  if (!(file instanceof Blob)) return { error: "Kies een Excel-bestand (.xlsx)." };
  const wb = await readProspectWorkbook(file);
  if ("error" in wb) return { error: wb.error };
  const repo = await getRepo();
  let prospects = null;
  if (!("error" in wb.prospects)) {
    const p = await svc.previewProspects(repo, wb.prospects);
    const brief = (r: (typeof p.new)[number]) => ({ row: r.row, source_id: r.source_id, name: r.name, stage: r.stage, priority: r.priority });
    prospects = {
      sheet: wb.prospects.sheet,
      new: p.new.map(brief),
      existing: p.existing.map((r) => ({ ...brief(r), contact_name: r.contact_name, match: r.match })),
      invalid: p.invalid,
    };
  }
  let systems = null;
  if (wb.systems) {
    const s = await svc.previewSystemProspects(repo, wb.systems);
    const brief = (r: (typeof s.new)[number]) => ({ row: r.row, name: r.name, system_name: r.system_name, note: r.note });
    systems = {
      sheet: wb.systems.sheet,
      new: s.new.map(brief),
      existing: s.existing.map((r) => ({ ...brief(r), contact_name: r.contact_name, match: r.match })),
      invalid: s.invalid,
    };
  }
  return { prospects, systems };
}

/** Importeert het bestand opnieuw ingelezen op de server (de voorvertoning wordt niet vertrouwd). */
export async function importProspectsAction(fd: FormData) {
  const file = fd.get("file");
  if (!(file instanceof Blob)) return { error: "Kies een Excel-bestand (.xlsx)." };
  const parsed = await readProspectFile(file);
  if ("error" in parsed) return { error: parsed.error };
  try {
    const r = await svc.importProspects(await getRepo(), parsed);
    done();
    return r;
  } catch {
    return { error: "Importeren is mislukt; er is niets opgeslagen. Probeer het opnieuw." };
  }
}

/** Importeert het tabblad "Salons met boekingssysteem" als prospects in het segment "heeft een systeem". */
export async function importSystemProspectsAction(fd: FormData) {
  const file = fd.get("file");
  if (!(file instanceof Blob)) return { error: "Kies een Excel-bestand (.xlsx)." };
  const wb = await readProspectWorkbook(file);
  if ("error" in wb) return { error: wb.error };
  if (!wb.systems) return { error: "Geen tabblad “Salons met boekingssysteem” gevonden." };
  try {
    const r = await svc.importSystemProspects(await getRepo(), wb.systems);
    done();
    return r;
  } catch {
    return { error: "Importeren is mislukt; er is niets opgeslagen. Probeer het opnieuw." };
  }
}
/** inDays: volgende actie over N dagen (Surinaamse kalenderdag). */
export async function logTouchpointAction(input: TouchpointIn & { inDays?: number }) {
  const { inDays, ...rest } = input;
  const nextActionDate = inDays ? format(addDays(parseISO(localDay(new Date())), inDays), "yyyy-MM-dd") : rest.nextActionDate;
  await svc.logTouchpoint(await getRepo(), { ...rest, nextActionDate });
  done();
}
export async function moveDealAction(id: string, stage: DealStage) {
  await svc.moveDeal(await getRepo(), id, stage);
  done();
}
export async function updateDealAction(id: string, patch: z.input<typeof DealPatch>) {
  await (await getRepo()).update("deals", id, DealPatch.parse(patch));
  done();
}
export async function createProjectAction(input: z.input<typeof ProjectInput>) {
  await (await getRepo()).insert("projects", ProjectInput.parse(input));
  done();
}
export async function updateProjectAction(id: string, patch: Partial<z.input<typeof ProjectInput>>) {
  await (await getRepo()).update("projects", id, ProjectInput.partial().parse(patch));
  done();
}
export async function saveTaskAction(input: TaskIn, id?: string) {
  const task = TaskInput.parse(input);
  const repo = await getRepo();
  if (id === undefined) {
    await repo.insert("tasks", task);
  } else {
    await repo.update("tasks", z.uuid().parse(id), task);
  }
  done();
}
export async function updateTaskStatusAction(id: string, status: z.input<typeof TaskStatusInput>) {
  await (await getRepo()).update("tasks", z.uuid().parse(id), { status: TaskStatusInput.parse(status) });
  done();
}
export async function importTasksAction(raw: string) {
  if (typeof raw !== "string" || new TextEncoder().encode(raw).byteLength > 500_000) {
    return { error: "Gebruik een bestand van maximaal 500 kB." };
  }
  let content: unknown;
  try {
    content = JSON.parse(raw);
  } catch {
    return { error: "Dit bestand bevat geen geldige JSON." };
  }
  const parsed = TaskImportInput.safeParse(content);
  if (!parsed.success) {
    const index = parsed.error.issues[0]?.path[1];
    return { error: typeof index === "number"
      ? `Controleer de velden van opdracht ${index + 1} in het importbestand.`
      : "Gebruik een Cockpit-importbestand met versie 1 en 1 tot 200 opdrachten." };
  }
  const inserted = await (await getRepo()).importTasks(parsed.data.tasks);
  done();
  return { inserted, skipped: parsed.data.tasks.length - inserted };
}
export async function createPaymentAction(input: z.input<typeof PaymentInput>) {
  await (await getRepo()).insert("payments", PaymentInput.parse(input));
  done();
}
export async function markPaymentReceivedAction(id: string) {
  await (await getRepo()).update("payments", id, { status: "ontvangen" });
  done();
}
export async function createSubscriptionAction(input: z.input<typeof SubscriptionInput>) {
  await (await getRepo()).insert("subscriptions", SubscriptionInput.parse(input));
  done();
}
export async function setSubscriptionStatusAction(id: string, status: SubscriptionStatus) {
  await (await getRepo()).update("subscriptions", id, { status });
  done();
}
export async function setFxRateAction(input: z.input<typeof FxRateInput>) {
  await (await getRepo()).insert("fx_rates", FxRateInput.parse(input));
  done();
}
export async function createGoalAction(input: z.input<typeof GoalInput>) {
  await (await getRepo()).insert("goals", GoalInput.parse(input));
  done();
}
export async function addNoteAction(input: z.input<typeof NoteInput>) {
  await (await getRepo()).insert("notes", NoteInput.parse(input));
  done();
}
export async function setRoutineAction(date: string, isDone: boolean) {
  await (await getRepo()).setRoutine(date, isDone);
  done();
}
export async function setGoalCurrentAction(id: string, current: number) {
  await (await getRepo()).update("goals", id, { current: Math.max(0, Math.round(current)) });
  done();
}

/**
 * Nieuwe intakesleutel voor de geplande Claude-taak. De vorige actieve sleutel wordt ingetrokken.
 * De sleutel zelf wordt alleen nu teruggegeven (eenmalig tonen); Cockpit bewaart alleen de hash.
 */
export async function createIntakeKeyAction(label?: string) {
  const name = z.string().trim().min(1).max(60).catch("Claude-prospecting").parse(label ?? "Claude-prospecting");
  const k = newIntakeToken();
  await (await getRepo()).createIntakeKey({ hash: k.hash, prefix: k.prefix, label: name });
  done();
  return { token: k.token, prefix: k.prefix };
}
export async function revokeIntakeKeyAction(id: string) {
  await (await getRepo()).revokeIntakeKey(z.string().min(1).parse(id));
  done();
}
export async function updateContactSegmentAction(contactId: string, patch: z.input<typeof ContactSegmentPatch>) {
  await (await getRepo()).update("contacts", contactId, ContactSegmentPatch.parse(patch));
  done();
}
/** Betaling bij een deal vastleggen (bv. aanbetaling ontvangen); saldo volgt uit dealwaarde − ontvangen. */
export async function recordDealPaymentAction(dealId: string, input: Omit<z.input<typeof PaymentInput>, "deal_id" | "project_id">) {
  await (await getRepo()).insert("payments", PaymentInput.parse({ ...input, deal_id: dealId, project_id: null }));
  done();
}
