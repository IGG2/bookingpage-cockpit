import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import { bookingDemos } from "@/lib/booking-demos";
import { isDemo } from "@/lib/env";

export function agentConfig() {
  const workspace = process.env.OUTREACH_WORKSPACE_ID;
  const key = process.env.CRON_SECRET;
  if (isDemo() || !workspace || !key || !/^[a-f0-9]{64}$/.test(key)) return null;
  return {
    workspace, key,
    number: process.env.WHATSAPP_PHONE_NUMBER_ID,
    token: process.env.WHATSAPP_ACCESS_TOKEN,
    appSecret: process.env.WHATSAPP_APP_SECRET,
    verifyToken: process.env.WHATSAPP_VERIFY_TOKEN,
    version: process.env.WHATSAPP_GRAPH_VERSION ?? "v24.0",
    language: process.env.WHATSAPP_TEMPLATE_LANGUAGE ?? "nl",
    warm: process.env.WHATSAPP_WARM_TEMPLATE,
    cold: process.env.WHATSAPP_COLD_TEMPLATE,
    booking: process.env.WHATSAPP_BOOKING_PITCH_TEMPLATE,
  };
}

export type AgentConfig = NonNullable<ReturnType<typeof agentConfig>>;
export function providerConfigured(config: AgentConfig | null) {
  return !!(config?.number && /^\d+$/.test(config.number) && config.token && config.appSecret && config.verifyToken &&
    /^v\d+\.\d+$/.test(config.version) && config.booking);
}

export function sameSecret(actual: string, expected: string) {
  const a = Buffer.from(actual), b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}

export function validSignature(raw: string, header: string, secret: string) {
  const expected = "sha256=" + createHmac("sha256", secret).update(raw).digest("hex");
  return sameSecret(header, expected);
}

export function workerRpc(config: AgentConfig) {
  const client = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  return async <T>(fn: string, args: Record<string, unknown> = {}) => {
    const { data, error } = await client.rpc(fn, { ...args, p_workspace: config.workspace, p_key: config.key });
    if (error) throw new Error("WhatsApp-agent: databaseactie mislukt");
    return data as T;
  };
}

type Result = { status: "accepted"; id: string } | { status: "failed" | "unknown"; id: null };

/** The booking pitch includes two demo URLs in addition to the company name. */
export async function sendFollowup(
  config: AgentConfig, entry: { phone: string; company: string; segment: "warm" | "cold"; purpose?: "booking_pitch" | "followup"; industry?: string | null }, send = fetch,
): Promise<Result> {
  const pitch = entry.purpose === "booking_pitch";
  const template = pitch ? config.booking : config[entry.segment];
  if (!template || !providerConfigured(config)) return { status: "failed", id: null };
  const variables = [entry.company.replace(/\s+/g, " ").trim().slice(0, 120)];
  if (pitch) variables.push(...bookingDemos(entry.industry).map((demo) => demo.url));
  try {
    const response = await send(`https://graph.facebook.com/${config.version}/${config.number}/messages`, {
      method: "POST",
      headers: { Authorization: `Bearer ${config.token}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        messaging_product: "whatsapp", to: entry.phone.replace(/^\+/, ""), type: "template",
        template: {
          name: template, language: { code: config.language },
          components: [{ type: "body", parameters: variables.map((text) => ({ type: "text", text })) }],
        },
      }),
      signal: AbortSignal.timeout(4_000), redirect: "error", cache: "no-store",
    });
    if (!response.ok) return { status: response.status < 500 ? "failed" : "unknown", id: null };
    const body = await response.json();
    const id: unknown = body?.messages?.[0]?.id;
    return typeof id === "string" && id.length <= 256 ? { status: "accepted", id } : { status: "unknown", id: null };
  } catch {
    // Meta kan een bericht hebben aangenomen vóór een time-out. Niet blind opnieuw verzenden.
    return { status: "unknown", id: null };
  }
}
