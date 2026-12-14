import { z } from "zod";
import { agentConfig, sameSecret, validSignature, workerRpc } from "@/integrations/whatsapp";

export const dynamic = "force-dynamic";

const message = z.object({
  id: z.string().min(1).max(256), from: z.string().regex(/^\d{7,15}$/), timestamp: z.coerce.number().int().nonnegative().max(10_000_000_000),
  text: z.object({ body: z.string() }).optional(),
  button: z.object({ text: z.string() }).optional(),
  interactive: z.object({ button_reply: z.object({ title: z.string() }).optional() }).optional(),
});

const events = z.object({
  object: z.literal("whatsapp_business_account"),
  entry: z.array(z.object({ changes: z.array(z.object({
    field: z.string(),
    value: z.object({
      metadata: z.object({ phone_number_id: z.string() }).optional(),
      messages: z.array(z.unknown()).optional(),
      statuses: z.array(z.unknown()).optional(),
    }),
  })) })),
});

const status = z.object({ id: z.string().min(1).max(256), status: z.enum(["delivered", "read", "failed"]) });

export function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  const token = agentConfig()?.verifyToken;
  if (!token || params.get("hub.mode") !== "subscribe" || !sameSecret(params.get("hub.verify_token") ?? "", token)) return new Response(null, { status: 403 });
  return new Response(params.get("hub.challenge") ?? "", { headers: { "Content-Type": "text/plain; charset=utf-8" } });
}

export async function POST(request: Request) {
  const config = agentConfig();
  if (!config?.appSecret || !config.number) return new Response(null, { status: 403 });
  const raw = await request.text();
  if (Buffer.byteLength(raw) > 256_000) return new Response(null, { status: 413 });
  if (!validSignature(raw, request.headers.get("x-hub-signature-256") ?? "", config.appSecret)) return new Response(null, { status: 403 });

  try {
    const payload = events.safeParse(JSON.parse(raw));
    if (!payload.success) return new Response(null, { status: 200 });
    const rpc = workerRpc(config);
    for (const entry of payload.data.entry) {
      for (const { field, value } of entry.changes) {
        if (field !== "messages" || value.metadata?.phone_number_id !== config.number) continue;
        for (const item of value.messages ?? []) {
          const p = message.safeParse(item);
          if (!p.success) continue;
          const m = p.data;
          const text = m.text?.body ?? m.button?.text ?? m.interactive?.button_reply?.title ?? "";
          await rpc("outreach_webhook", {
            p_event: m.id, p_status: "incoming", p_phone: `+${m.from}`, p_at: new Date(m.timestamp * 1000).toISOString(),
            p_stop: /^(stop\b|afmeld|unsubscribe\b|geen (?:meer )?berichten|stuur (?:mij |me )?geen)/i.test(text.trim()),
          });
        }
        for (const item of value.statuses ?? []) {
          const p = status.safeParse(item);
          if (p.success) await rpc("outreach_webhook", { p_event: p.data.id, p_status: p.data.status, p_phone: null, p_at: new Date().toISOString(), p_stop: false });
        }
      }
    }
    return new Response(null, { status: 200 });
  } catch {
    return new Response(null, { status: 500 });
  }
}
