import { afterEach, expect, test, vi } from "vitest";
import { claudeConfigured, claudeText } from "@/integrations/claude";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

test("Claude gebruikt de ingestelde omgeving voor uitsluitend de opdrachttekst", async () => {
  vi.stubEnv("ANTHROPIC_API_KEY", "fictieve-testwaarde");
  vi.stubEnv("CRM_AI_CLAUDE_MODEL", "claude-test");
  const fetch = vi.fn<typeof globalThis.fetch>().mockResolvedValue(Response.json({
    stop_reason: "end_turn", content: [{ type: "text", text: "Uitgewerkt testplan." }],
  }));
  vi.stubGlobal("fetch", fetch);
  expect(claudeConfigured()).toBe(true);
  expect(await claudeText("Maak een testplan.", "Test de mobiele weergave.", 900))
    .toEqual({ ok: true, text: "Uitgewerkt testplan." });
  const [url, init] = fetch.mock.calls[0];
  expect(url).toBe("https://api.anthropic.com/v1/messages");
  expect(init?.redirect).toBe("error");
  expect(JSON.parse(String(init?.body))).toEqual({
    model: "claude-test", system: "Maak een testplan.", max_tokens: 900,
    messages: [{ role: "user", content: "Test de mobiele weergave." }],
  });
});

test("Claude wordt niet aangeroepen zonder expliciete configuratie", async () => {
  vi.stubEnv("ANTHROPIC_API_KEY", "");
  vi.stubEnv("CRM_AI_CLAUDE_MODEL", "claude-test");
  const fetch = vi.fn();
  vi.stubGlobal("fetch", fetch);
  expect(claudeConfigured()).toBe(false);
  expect(await claudeText("Test", "Test", 20)).toMatchObject({ ok: false });
  expect(fetch).not.toHaveBeenCalled();
});
