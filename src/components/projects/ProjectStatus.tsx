import { getRepoStatus } from "@/integrations/github";
import { getLatestDeployment } from "@/integrations/vercel";

const REASON = { geen_token: "geen token ingesteld", niet_gevonden: "niet gevonden", fout: "tijdelijk niet bereikbaar" };
const STATE_CLS: Record<string, string> = { READY: "bg-ok text-white", ERROR: "bg-danger text-white" };

/** Server component: haalt GitHub- en Vercel-status op (gecachet). */
export async function ProjectStatus({ repo, vercel }: { repo: string | null; vercel: string | null }) {
  const [gh, vc] = await Promise.all([repo ? getRepoStatus(repo) : null, vercel ? getLatestDeployment(vercel) : null]);
  return (
    <div className="space-y-1 text-xs">
      {gh && (gh.ok
        ? <p className="text-muted">GitHub: “{gh.lastCommitMsg}” · {gh.openIssues} open issues</p>
        : <p className="text-muted">GitHub: {REASON[gh.reason]}</p>)}
      {vc && (vc.ok
        ? <p><span className={`pill ${STATE_CLS[vc.state] ?? ""}`}>Vercel {vc.state}</span> <a href={vc.url} className="text-accent hover:underline" target="_blank">preview</a></p>
        : <p className="text-muted">Vercel: {REASON[vc.reason]}</p>)}
    </div>
  );
}
