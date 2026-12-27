import { z } from "zod";
import type { ProjectStage } from "./types";

export const AI_PROVIDERS = ["openai", "claude"] as const;
export const AI_PROVIDER_LABELS = { openai: "ChatGPT", claude: "Claude" } as const;
export type AiProvider = (typeof AI_PROVIDERS)[number];

export const RunRequest = z.object({
  taskId: z.uuid(), runId: z.uuid(), provider: z.enum(AI_PROVIDERS), brief: z.string().trim().min(20).max(4000),
  confirmed: z.literal(true),
});
export const RunReview = z.object({ taskId: z.uuid(), runId: z.uuid(), approve: z.boolean() });

export type ProjectAiRun = {
  id: string; task_id: string; project_id: string; phase: ProjectStage;
  provider: AiProvider; brief: string; status: "running" | "review" | "failed" | "approved" | "revision";
  result: string | null; error: string | null; created_at: string; finished_at: string | null; reviewed_at: string | null;
};

export const AI_PHASE_GUIDANCE: Record<ProjectStage, string> = {
  intake: "Vat de vereisten samen en maak open vragen zichtbaar.",
  design: "Werk de structuur, stijl en beoordelingscriteria uit.",
  bouw: "Maak een technische uitwerking of een concreet testplan.",
  review_klant: "Beoordeel het aangeleverde werk en geef concrete verbeterpunten.",
  live: "Bereid de controle voor publicatie voor met criteria, verificatie en terugvalplan.",
  onderhoud: "Werk acties uit voor incidenten, verbeteringen of periodieke controles.",
};

export const AI_RUN_LABELS: Record<ProjectAiRun["status"], string> = {
  running: "Bezig", review: "Klaar voor beoordeling", failed: "Mislukt", approved: "Goedgekeurd", revision: "Aanpassing gevraagd",
};

export function staleRun(run: ProjectAiRun, now = Date.now()) {
  return run.status === "running" && now - Date.parse(run.created_at) > 120_000;
}
