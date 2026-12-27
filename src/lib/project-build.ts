import { z } from "zod";
import type { Project } from "./types";

const httpsLink = (hostMatches: (url: URL) => boolean) => z.string().trim().max(800).transform(v => v || null).refine(value => {
  if (value === null) return true;
  try {
    const url = new URL(value);
    return url.protocol === "https:" && !url.username && !url.password && !url.port && hostMatches(url);
  } catch {
    return false;
  }
}, "Vul een geldige HTTPS-link voor dit veld in.");

export const ProjectBuildInput = z.strictObject({
  build_brief: z.string().trim().max(2400).transform(v => v || null),
  build_session_url: httpsLink(u => u.hostname === "claude.ai" && u.pathname.startsWith("/code/")),
  build_preview_url: httpsLink(u => (u.hostname.endsWith(".vercel.app") || u.hostname.endsWith(".vercel.run")) && !u.search),
  build_pr_url: httpsLink(u => u.hostname === "github.com" && /^\/[^/]+\/[^/]+\/pull\/\d+\/?$/.test(u.pathname)),
  build_evidence: z.string().trim().max(2400).transform(v => v || null),
});
export type ProjectBuild = z.output<typeof ProjectBuildInput>;

export const projectHref = (id: string) => `/projecten#project-${encodeURIComponent(id)}`;
export const projectTemplateHref = (id: string) => `/templates?project=${encodeURIComponent(id)}#koppelproject`;

export function projectBuildBrief(project: Project, demoUrl: string | null) {
  return [
    `Bouwopdracht voor ${project.name}`,
    project.github_repo && `Bronrepository: ${project.github_repo}`,
    demoUrl && `Bestaande demo: ${demoUrl}`,
    project.build_brief || "Bevestig de afgebakende scope en maak een toetsbare bouwopdracht.",
    "Werk op een aparte branch en test in een geïsoleerde Vercel-preview met fictieve data.",
    "Lever de pull request, preview-URL en bewijs van desktop-, mobiele en functionele tests.",
    "Wijzigingen aan de productieomgeving volgen na expliciete goedkeuring.",
  ].filter(Boolean).join("\n");
}
