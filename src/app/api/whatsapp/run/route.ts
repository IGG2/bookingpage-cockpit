import { OUTREACH_ACTIVATION_APPROVED } from "@/lib/booking-pitch";
import { agentConfig, providerConfigured, sameSecret, sendFollowup, workerRpc } from "@/integrations/whatsapp";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function GET(request: Request) {
  const config = agentConfig();
  if (!config || !sameSecret(request.headers.get("authorization") ?? "", `Bearer ${config.key}`)) {
    return Response.json({ ok: false }, { status: 401 });
  }
  if (!providerConfigured(config)) return Response.json({ ok: true, status: "waiting_for_whatsapp" });

  if (!OUTREACH_ACTIVATION_APPROVED) return Response.json({ ok: true, status: "activation_blocked" });

  try {
    const rpc = workerRpc(config);
    type Claim = { id: string; segment: "warm" | "cold"; purpose: "booking_pitch" | "followup" };
    const entries = await rpc<Claim[]>("outreach_claim_bookings", { p_warm: !!config.warm, p_cold: !!config.cold, p_pitch: !!config.booking });
    let accepted = 0;
    let pitched = 0;
    for (const entry of entries) {
      const isPitch = entry.purpose === "booking_pitch";
      const [recipient] = await rpc<{ phone: string; company: string; industry?: string | null }[]>(
        isPitch ? "outreach_pitch_recipient" : "outreach_recipient", { p_id: entry.id },
      );
      const result = recipient ? await sendFollowup(config, { ...recipient, ...entry }) : { status: "skipped", id: null };
      await rpc("outreach_finish", { p_id: entry.id, p_status: result.status, p_provider: result.id });
      if (result.status === "accepted") {
        accepted++;
        if (isPitch) pitched++;
      }
    }
    return Response.json({ ok: true, processed: entries.length, accepted, pitched });
  } catch {
    return Response.json({ ok: false }, { status: 500 });
  }
}
