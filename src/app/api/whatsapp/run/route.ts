import { agentConfig, providerConfigured, sameSecret, sendFollowup, workerRpc } from "@/integrations/whatsapp";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function GET(request: Request) {
  const config = agentConfig();
  if (!config || !sameSecret(request.headers.get("authorization") ?? "", `Bearer ${config.key}`)) {
    return Response.json({ ok: false }, { status: 401 });
  }
  if (!providerConfigured(config)) return Response.json({ ok: true, status: "waiting_for_whatsapp" });

  try {
    const rpc = workerRpc(config);
    const entries = await rpc<{ id: string; segment: "warm" | "cold" }[]>("outreach_claim", { p_warm: !!config.warm, p_cold: !!config.cold });
    let accepted = 0;
    for (const entry of entries) {
      const [recipient] = await rpc<{ phone: string; company: string }[]>("outreach_recipient", { p_id: entry.id });
      const result = recipient ? await sendFollowup(config, { ...recipient, segment: entry.segment }) : { status: "skipped", id: null };
      await rpc("outreach_finish", { p_id: entry.id, p_status: result.status, p_provider: result.id });
      if (result.status === "accepted") accepted++;
    }
    return Response.json({ ok: true, processed: entries.length, accepted });
  } catch {
    return Response.json({ ok: false }, { status: 500 });
  }
}
