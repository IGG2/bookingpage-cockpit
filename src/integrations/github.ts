export type Fail = { ok: false; reason: "geen_token" | "niet_gevonden" | "fout" };
export type RepoStatus = { ok: true; lastCommitAt: string; lastCommitMsg: string; openIssues: number } | Fail;

/** Status van een GitHub-repo ("owner/name"); gooit nooit. Gecachet 5 min. */
export async function getRepoStatus(repo: string, token = process.env.GITHUB_TOKEN): Promise<RepoStatus> {
  if (!token) return { ok: false, reason: "geen_token" };
  const init = { headers: { Authorization: `Bearer ${token}`, Accept: "application/vnd.github+json" }, next: { revalidate: 300 } } as RequestInit;
  try {
    const [info, commits] = await Promise.all([
      fetch(`https://api.github.com/repos/${repo}`, init),
      fetch(`https://api.github.com/repos/${repo}/commits?per_page=1`, init),
    ]);
    if (info.status === 404 || commits.status === 404) return { ok: false, reason: "niet_gevonden" };
    if (!info.ok || !commits.ok) return { ok: false, reason: "fout" };
    const i = await info.json();
    const [c] = await commits.json();
    return { ok: true, lastCommitAt: c?.commit?.author?.date ?? "", lastCommitMsg: (c?.commit?.message ?? "").split("\n")[0], openIssues: i.open_issues_count ?? 0 };
  } catch {
    return { ok: false, reason: "fout" };
  }
}
