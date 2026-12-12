import "server-only";
import { getVercelOidcToken } from "@vercel/oidc";
import { z } from "zod";

const model = "gpt-4.1-mini";

type OpenAiResult = { ok: true; text: string } | { ok: false; error: string };

const responseSchema = z.object({
  status: z.string().optional(),
  output: z.array(z.object({
    type: z.string(),
    content: z.array(z.object({ type: z.string(), text: z.string().optional() })).optional(),
  })),
});
const errorFields = z.object({ code: z.string().nullish(), type: z.string().nullish(), message: z.string().optional() });
const errorSchema = errorFields.extend({ error: errorFields.optional() });

export function openAiEnabled(workspaceId: string | null) {
  return workspaceId !== null && workspaceId === process.env.OPENAI_WORKSPACE_ID;
}

async function connection() {
  const directKey = process.env.OPENAI_API_KEY?.trim();
  if (directKey) {
    return { token: directKey, url: "https://api.openai.com/v1/responses", model, service: "OpenAI" };
  }

  try {
    const gatewayKey = process.env.AI_GATEWAY_API_KEY?.trim();
    const token = gatewayKey || await getVercelOidcToken();
    if (token) {
      return { token, url: "https://ai-gateway.vercel.sh/v1/responses", model: `openai/${model}`, service: "Vercel AI Gateway" };
    }
  } catch {
    // Buiten Vercel is er zonder sleutel geen projecttoken.
  }
  return null;
}

async function explainAccessError(response: Response, service: string) {
  const parsed = errorSchema.safeParse(await response.json().catch(() => null));
  const detail = parsed.data?.error ?? parsed.data;
  if (service === "Vercel AI Gateway" && response.status === 403) {
    if (detail?.type === "customer_verification_required" || detail?.code === "customer_verification_required") {
      return "Activeer Vercel AI Gateway met een geldige betaalmethode voor dit team.";
    }
    if (/\bfree[- ]tier\b/i.test(detail?.message ?? "")) {
      return "Dit OpenAI-model is niet beschikbaar met het gratis tegoed van dit Vercel-team.";
    }
    if (/\b(?:allowlist|team restrictions?|not allowed (?:by|for) your team)\b/i.test(detail?.message ?? "")) {
      return "Een model- of providerinstelling van het Vercel-team blokkeert deze aanvraag.";
    }
  }
  return `${service} weigert de toegang (HTTP ${response.status}).`;
}

export async function openAiText(instructions: string, input: string, maxOutputTokens: number): Promise<OpenAiResult> {
  const provider = await connection();
  if (!provider) return { ok: false, error: "Er zijn geen OpenAI-verbindingsgegevens beschikbaar in Vercel." };

  try {
    const response = await fetch(provider.url, {
      method: "POST",
      headers: { Authorization: `Bearer ${provider.token}`, "Content-Type": "application/json" },
      body: JSON.stringify({ model: provider.model, instructions, input, max_output_tokens: maxOutputTokens, store: false }),
      signal: AbortSignal.timeout(12_000),
      cache: "no-store",
      redirect: "error",
    });
    if (response.status === 401 || response.status === 403) {
      return { ok: false, error: await explainAccessError(response, provider.service) };
    }
    if (response.status === 402 || response.status === 429) {
      return { ok: false, error: "Controleer het tegoed of de gebruikslimiet van de OpenAI-verbinding." };
    }
    if (!response.ok) return { ok: false, error: "OpenAI kon het verzoek niet verwerken." };

    const parsed = responseSchema.safeParse(await response.json());
    if (!parsed.success || (parsed.data.status && parsed.data.status !== "completed")) {
      return { ok: false, error: "OpenAI gaf geen volledig antwoord." };
    }
    const text = parsed.data.output
      .filter((item) => item.type === "message")
      .flatMap((item) => item.content ?? [])
      .filter((part) => part.type === "output_text")
      .map((part) => part.text ?? "")
      .join("\n")
      .trim();
    return text ? { ok: true, text } : { ok: false, error: "OpenAI gaf geen tekst terug." };
  } catch {
    return { ok: false, error: "De OpenAI-verbinding is tijdelijk niet bereikbaar." };
  }
}
