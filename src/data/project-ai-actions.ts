"use server";

import { revalidatePath } from "next/cache";
import { RunRequest, RunReview } from "@/lib/project-ai";
import { reviewProjectAi, runProjectAi } from "./project-ai";

const refresh = (taskId: string) => {
  revalidatePath(`/opdrachten/${taskId}/ai`);
  revalidatePath("/opdrachten");
  revalidatePath("/projecten");
};

export async function runProjectAiAction(raw: unknown) {
  const input = RunRequest.safeParse(raw);
  if (!input.success) return { error: "Kies een uitvoerder, bevestig de opdracht en vul minimaal 20 tekens in." };
  try {
    const error = await runProjectAi(input.data);
    refresh(input.data.taskId);
    return { error };
  } catch {
    return { error: "De uitvoering kon niet worden bevestigd. Vernieuw de pagina voor de actuele status." };
  }
}

export async function reviewProjectAiAction(raw: unknown) {
  const input = RunReview.safeParse(raw);
  if (!input.success) return { error: "Kies een resultaat om te beoordelen." };
  try {
    const saved = await reviewProjectAi(input.data);
    refresh(input.data.taskId);
    return { error: saved ? null : "De beoordeling kon niet worden opgeslagen. Controleer de projectfase en de taakstatus." };
  } catch {
    return { error: "De beoordeling kon niet worden opgeslagen." };
  }
}
