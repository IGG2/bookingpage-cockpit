import "server-only";
import { z } from "zod";

const message = z.object({
  stop_reason: z.literal("end_turn"),
  content: z.array(z.object({ type: z.string(), text: z.string().optional() })),
});

function config() {
  const key = process.env.ANTHROPIC_API_KEY?.trim();
  const model = process.env.CRM_AI_CLAUDE_MODEL?.trim();
  return key && model?.startsWith("claude-") ? { key, model } : null;
}

export const claudeConfigured = () => config() !== null;

export async function claudeText(instructions: string, input: string, maxTokens: number) {
  const settings = config();
  if (!settings) return { ok: false as const, error: "De Claude-verbinding is nog niet ingesteld." };
  try {
    const response = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: { "x-api-key": settings.key, "anthropic-version": "2023-06-01", "content-type": "application/json" },
      body: JSON.stringify({
        model: settings.model, system: instructions, max_tokens: maxTokens,
        messages: [{ role: "user", content: input }],
      }),
      signal: AbortSignal.timeout(15_000), cache: "no-store", redirect: "error",
    });
    if (!response.ok) return { ok: false as const, error: "Claude kon het verzoek niet verwerken." };
    const body = message.safeParse(await response.json());
    const text = body.success ? body.data.content.filter(block => block.type === "text").map(block => block.text ?? "").join("\n").trim() : "";
    return text ? { ok: true as const, text } : { ok: false as const, error: "Claude gaf geen volledig antwoord." };
  } catch {
    return { ok: false as const, error: "De Claude-verbinding is tijdelijk niet bereikbaar." };
  }
}
