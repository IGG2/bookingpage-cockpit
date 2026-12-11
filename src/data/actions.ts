"use server";
import { revalidatePath } from "next/cache";
import { addDays, format, parseISO } from "date-fns";
import { localDay } from "@/lib/today";
import type { DealStage, SubscriptionStatus } from "@/lib/types";
import { getRepo } from "./index";
import { DealPatch, FxRateInput, GoalInput, NoteInput, PaymentInput, ProjectInput, SubscriptionInput, TaskImportInput, TaskInput, TaskStatusInput, type QuickAddLead, type TaskIn, type TouchpointIn } from "./schemas";
import * as svc from "./service";
import { z } from "zod";

const done = () => revalidatePath("/", "layout");

export async function quickAddLeadAction(input: QuickAddLead) {
  const r = await svc.quickAddLead(await getRepo(), input);
  done();
  return r;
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
