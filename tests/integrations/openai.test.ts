import { getVercelOidcToken } from "@vercel/oidc";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { openAiEnabled, openAiText } from "@/integrations/openai";

vi.mock("@vercel/oidc", () => ({ getVercelOidcToken: vi.fn() }));

const oidc = vi.mocked(getVercelOidcToken);
const answer = () => new Response(JSON.stringify({
  status: "completed",
  output: [
    { type: "reasoning" },
    { type: "message", content: [{ type: "output_text", text: "OK" }] },
  ],
}));

beforeEach(() => {
  vi.stubEnv("OPENAI_API_KEY", "");
  vi.stubEnv("AI_GATEWAY_API_KEY", "");
  oidc.mockReset();
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
});

test("stuurt een beperkt verzoek via het Vercel-projecttoken en leest alleen antwoordtekst", async () => {
  oidc.mockResolvedValue("fictief-projecttoken");
  const fetchMock = vi.spyOn(globalThis, "fetch").mockResolvedValue(answer());
  expect(await openAiText("Antwoord kort.", "Verbindingstest", 24)).toEqual({ ok: true, text: "OK" });

  const [url, init] = fetchMock.mock.calls[0];
  expect(url).toBe("https://ai-gateway.vercel.sh/v1/responses");
  expect(init?.headers).toMatchObject({ Authorization: "Bearer fictief-projecttoken" });
  expect(JSON.parse(String(init?.body))).toEqual({
    model: "openai/gpt-4.1-mini", instructions: "Antwoord kort.", input: "Verbindingstest", max_output_tokens: 24, store: false,
  });
});

test("gebruikt een eigen OpenAI-projectsleutel alleen op api.openai.com", async () => {
  vi.stubEnv("OPENAI_API_KEY", "fictieve-eigen-sleutel");
  const fetchMock = vi.spyOn(globalThis, "fetch").mockResolvedValue(answer());
  expect(await openAiText("Antwoord kort.", "Verbindingstest", 24)).toMatchObject({ ok: true });
  expect(fetchMock.mock.calls[0][0]).toBe("https://api.openai.com/v1/responses");
  expect(JSON.parse(String(fetchMock.mock.calls[0][1]?.body)).model).toBe("gpt-4.1-mini");
  expect(oidc).not.toHaveBeenCalled();
});

test("doet geen verzoek zonder verbindingsgegevens", async () => {
  oidc.mockRejectedValue(new Error("Geen projecttoken"));
  const fetchMock = vi.spyOn(globalThis, "fetch");
  expect(await openAiText("Antwoord kort.", "Verbindingstest", 24)).toMatchObject({ ok: false });
  expect(fetchMock).not.toHaveBeenCalled();
});

test("geeft geen providerfout of sleutel terug bij geweigerde toegang", async () => {
  oidc.mockResolvedValue("fictief-projecttoken");
  vi.spyOn(globalThis, "fetch").mockResolvedValue(new Response("interne providerinformatie", { status: 401 }));
  expect(await openAiText("Antwoord kort.", "Verbindingstest", 24)).toEqual({
    ok: false, error: "Vercel AI Gateway weigert de toegang (HTTP 401).",
  });
});

test("benoemt de vereiste teamverificatie zonder een verificatielink terug te geven", async () => {
  oidc.mockResolvedValue("fictief-projecttoken");
  vi.spyOn(globalThis, "fetch").mockResolvedValue(new Response(JSON.stringify({
    error: { type: "customer_verification_required", message: "Verifieer via https://example.test/fictieve-privélink" },
  }), { status: 403 }));
  expect(await openAiText("Antwoord kort.", "Verbindingstest", 24)).toEqual({
    ok: false, error: "Activeer Vercel AI Gateway met een geldige betaalmethode voor dit team.",
  });
});

test("herkent een model buiten het gratis Vercel-aanbod", async () => {
  oidc.mockResolvedValue("fictief-projecttoken");
  vi.spyOn(globalThis, "fetch").mockResolvedValue(new Response(JSON.stringify({
    error: { message: "This model is not available on the free tier." },
  }), { status: 403 }));
  expect(await openAiText("Antwoord kort.", "Verbindingstest", 24)).toEqual({
    ok: false, error: "Dit OpenAI-model is niet beschikbaar met het gratis tegoed van dit Vercel-team.",
  });
});

test("activeert alleen de aangewezen werkruimte", () => {
  vi.stubEnv("OPENAI_WORKSPACE_ID", "eigen-werkruimte");
  expect(openAiEnabled("eigen-werkruimte")).toBe(true);
  expect(openAiEnabled("andere-werkruimte")).toBe(false);
  expect(openAiEnabled(null)).toBe(false);
});
