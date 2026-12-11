import type { Fail } from "./github";

export type DeployState = "READY" | "ERROR" | "BUILDING" | "QUEUED" | "CANCELED";
export type Deployment = { ok: true; state: DeployState; url: string; createdAt: string } | Fail;

/** Laatste deployment van een Vercel-project; gooit nooit. Gecachet 5 min. */
export async function getLatestDeployment(projectId: string, token = process.env.VERCEL_TOKEN): Promise<Deployment> {
  if (!token) return { ok: false, reason: "geen_token" };
  const team = process.env.VERCEL_TEAM_ID ? `&teamId=${process.env.VERCEL_TEAM_ID}` : "";
  try {
    const res = await fetch(`https://api.vercel.com/v6/deployments?projectId=${encodeURIComponent(projectId)}&limit=1${team}`, {
      headers: { Authorization: `Bearer ${token}` }, next: { revalidate: 300 },
    } as RequestInit);
    if (res.status === 404) return { ok: false, reason: "niet_gevonden" };
    if (!res.ok) return { ok: false, reason: "fout" };
    const [d] = (await res.json()).deployments ?? [];
    if (!d) return { ok: false, reason: "niet_gevonden" };
    return { ok: true, state: d.state, url: `https://${d.url}`, createdAt: new Date(d.created).toISOString() };
  } catch {
    return { ok: false, reason: "fout" };
  }
}
