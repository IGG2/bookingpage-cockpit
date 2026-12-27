import "server-only";
import { createClient } from "@supabase/supabase-js";
import { isDemo } from "@/lib/env";
import { AI_PHASE_GUIDANCE, AI_PROVIDERS, staleRun, type AiProvider, type ProjectAiRun } from "@/lib/project-ai";
import { createServerSupabase, getWorkspaceId } from "@/lib/supabase/server";
import type { Project, Task } from "@/lib/types";
import { claudeConfigured, claudeText } from "@/integrations/claude";
import { openAiEnabled, openAiText } from "@/integrations/openai";
import { getDemoRepo } from "./index";

async function workspace() {
  return { sb: await createServerSupabase(), workspaceId: await getWorkspaceId() };
}

export function projectAiProviders(workspaceId: string): AiProvider[] {
  const available: AiProvider[] = [];
  if (workspaceId !== process.env.CRM_AI_WORKSPACE_ID || !process.env.SUPABASE_SERVICE_ROLE_KEY?.trim()) return available;
  if (process.env.CRM_AI_OPENAI_ENABLED === "1" && openAiEnabled(workspaceId)) available.push("openai");
  if (claudeConfigured()) available.push("claude");
  return available;
}

export async function loadProjectAi(taskId: string) {
  if (isDemo()) {
    const repo = await getDemoRepo();
    const task = repo.store.tasks.find(row => row.id === taskId);
    const project = repo.store.projects.find(row => row.id === task?.project_id);
    if (!task || !project) return null;
    return { task, project, runs: structuredClone(repo.store.projectAiRuns.filter(run => run.task_id === taskId).slice(0, 20)),
      providers: [...AI_PROVIDERS], demo: true, historyAvailable: true };
  }

  const { sb, workspaceId } = await workspace();
  const taskQuery = await sb.from("tasks").select("*").eq("id", taskId).eq("workspace_id", workspaceId).maybeSingle<Task>();
  if (taskQuery.error) throw new Error("De opdracht kon niet worden geladen.");
  const task = taskQuery.data;
  if (!task?.project_id) return null;
  const [project, runs] = await Promise.all([
    sb.from("projects").select("*").eq("id", task.project_id).eq("workspace_id", workspaceId).maybeSingle<Project>(),
    sb.from("project_ai_runs").select("id,task_id,project_id,phase,provider,brief,status,result,error,created_at,finished_at,reviewed_at")
      .eq("task_id", taskId).eq("workspace_id", workspaceId).order("created_at", { ascending: false }).limit(20).returns<ProjectAiRun[]>(),
  ]);
  if (project.error) throw new Error("Het project kon niet worden geladen.");
  if (!project.data) return null;
  const historyAvailable = !runs.error;
  return { task, project: project.data, runs: runs.data ?? [], demo: false, historyAvailable,
    providers: historyAvailable ? projectAiProviders(workspaceId) : [] };
}

type Start = { taskId: string; runId: string; provider: AiProvider; brief: string };

export async function runProjectAi(input: Start): Promise<string | null> {
  if (isDemo()) {
    const repo = await getDemoRepo();
    const task = repo.store.tasks.find(row => row.id === input.taskId);
    const project = repo.store.projects.find(row => row.id === task?.project_id);
    if (!task || !project || task.status === "afgerond") return "Kies een open projectopdracht.";
    if (repo.store.projectAiRuns.some(run => run.id === input.runId ||
        (run.task_id === task.id && (run.status === "running" || run.status === "review")))) {
      return "Deze opdracht wordt al uitgevoerd of wacht op beoordeling.";
    }
    const now = new Date().toISOString();
    repo.store.projectAiRuns.unshift({
      id: input.runId, task_id: task.id, project_id: project.id, phase: project.stage, provider: input.provider,
      brief: input.brief, status: "review", result: `Testresultaat\n\n${AI_PHASE_GUIDANCE[project.stage]}\n\nOpdracht\n${input.brief}`,
      error: null, created_at: now, finished_at: now, reviewed_at: null,
    });
    return null;
  }

  const { sb, workspaceId } = await workspace();
  if (!projectAiProviders(workspaceId).includes(input.provider)) return "Deze AI-verbinding staat uit voor je werkruimte.";
  const user = await sb.auth.getUser();
  if (user.error || !user.data.user) return "Log opnieuw in om de opdracht te starten.";

  const server = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
  const scope = { p_workspace: workspaceId, p_task: input.taskId, p_run: input.runId };
  const start = await server.rpc("start_project_ai_run", {
    ...scope, p_user: user.data.user.id, p_provider: input.provider, p_brief: input.brief,
  });
  if (start.error) return "De opdracht kon niet starten. Controleer of ze openstaat en aan een project is gekoppeld.";
  const run = start.data as ProjectAiRun | null;
  if (!run?.id) return "Deze opdracht is al gestart of wacht op beoordeling.";

  const instructions = "Werk in het Nederlands aan de expliciet opgegeven opdracht. " + AI_PHASE_GUIDANCE[run.phase] +
    " Lever een concreet resultaat met aannames of ontbrekende informatie. Claim geen wijzigingen, tests of publicaties die je niet hebt uitgevoerd.";
  const result = await (input.provider === "claude" ? claudeText : openAiText)(instructions, run.brief, 900);
  const finish = await server.rpc("finish_project_ai_run", {
    ...scope, p_result: result.ok ? result.text.slice(0, 12000) : null, p_error: result.ok ? null : result.error,
  });
  if (finish.error || !finish.data) return "De uitkomst kon niet worden geregistreerd. Controleer de status voordat je opnieuw start.";
  return result.ok ? null : result.error;
}

export async function reviewProjectAi(input: { taskId: string; runId: string; approve: boolean }) {
  if (isDemo()) {
    const repo = await getDemoRepo();
    const run = repo.store.projectAiRuns.find(row => row.id === input.runId && row.task_id === input.taskId && row.status === "review");
    if (!run) return false;
    if (input.approve) {
      const task = repo.store.tasks.find(row => row.id === input.taskId && row.project_id === run.project_id);
      const project = repo.store.projects.find(row => row.id === run.project_id && row.stage === run.phase);
      if (!task || !project || task.status === "afgerond") return false;
      await repo.update("tasks", task.id, { status: "afgerond" });
    }
    run.status = input.approve ? "approved" : "revision";
    run.reviewed_at = new Date().toISOString();
    return true;
  }
  const { sb, workspaceId } = await workspace();
  const result = await sb.rpc("review_project_ai_run", {
    p_workspace: workspaceId, p_task: input.taskId, p_run: input.runId, p_approve: input.approve,
  });
  return !result.error && result.data === true;
}

export async function listProjectAiStatuses(): Promise<Record<string, ProjectAiRun["status"]>> {
  if (isDemo()) {
    const repo = await getDemoRepo();
    return Object.fromEntries([...repo.store.projectAiRuns].reverse().map(run => [run.task_id, staleRun(run) ? "failed" : run.status]));
  }
  const { sb, workspaceId } = await workspace();
  const { data, error } = await sb.rpc("project_ai_statuses", { p_workspace: workspaceId });
  if (error) return {};
  return data as Record<string, ProjectAiRun["status"]>;
}
