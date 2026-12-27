import { getRepo } from "@/data";
import { AddProject } from "@/components/projects/ProjectControls";
import { SectionNav } from "@/components/ui/SectionNav";
import { TemplateStudio } from "@/components/templates/TemplateStudio";

export const dynamic = "force-dynamic";

export default async function TemplatesPage({ searchParams }: { searchParams: Promise<{ project?: string }> }) {
  const { project } = await searchParams;
  const projects = (await (await getRepo()).list("projects"))
    .map(({ id, name, type }) => ({ id, name, type }))
    .sort((a, b) => a.name.localeCompare(b.name, "nl"));
  return (
    <div className="space-y-4">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="large-title">Templates</h1>
          <p className="mt-1 text-sm text-muted">Kies een product, test de voorbeeldflow en bereid een klantproject voor.</p>
        </div>
        <AddProject />
      </header>
      <SectionNav section="Uitvoering" />
      <TemplateStudio projects={projects} initialProject={projects.find(p => p.id === project)} />
    </div>
  );
}
