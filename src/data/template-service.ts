import { z } from "zod";
import type { Repo } from "./repo";
import { TaskInput } from "./schemas";
import { buildTemplatePlan, isTemplateCompatible, TemplateConfigSchema } from "@/lib/template-catalog";

const ApplyTemplateSchema = z.object({ projectId: z.uuid(), config: TemplateConfigSchema, confirmed: z.literal(true) }).strict();
export type ApplyTemplateInput = z.input<typeof ApplyTemplateSchema>;
export class TemplateApplyError extends Error {}

export async function applyTemplate(repo: Repo, input: unknown) {
  const parsed = ApplyTemplateSchema.safeParse(input);
  if (!parsed.success) throw new TemplateApplyError("Controleer de configuratie en bevestig het aanmaken van opdrachten.");
  const { projectId, config } = parsed.data;
  // Alleen projecten in de eigen workspace. De samengestelde FK en RLS beschermen ook de uiteindelijke insert.
  const project = (await repo.list("projects")).find(p => p.id === projectId);
  if (!project) throw new TemplateApplyError("Project niet gevonden in je werkruimte.");
  if (!isTemplateCompatible(config.template, project.type)) throw new TemplateApplyError("Deze template past niet bij het geregistreerde projecttype.");
  const plan = buildTemplatePlan(config);
  const tasks = plan.tasks.map(t => {
    const validated = TaskInput.parse({
      title: t.title, workstream: t.workstream, priority: t.priority,
      status: "te_doen", project_id: projectId,
      next_step: t.next, due_date: null, source_url: null,
    });
    const { project_id: _id, ...rest } = validated;
    void _id;
    // Stabiele taakidentiteit per project, ook na template-updates. Herhaling overschrijft geen voortgang.
    return { ...rest, import_key: `tpl/${projectId}/${t.key}` };
  });
  const inserted = await repo.importTasks(tasks, projectId);
  return { ok: true as const, projectId, inserted, skipped: tasks.length - inserted };
}
