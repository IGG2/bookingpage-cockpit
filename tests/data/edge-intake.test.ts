import { afterEach, expect, test, vi } from "vitest";
import { handle, serverKeyFrom } from "../../supabase/functions/prospect-intake/handler";
import { edgeIntakeUrl, pickIntakeResult, runIntake } from "@/data/intake";

// Fictief: geen echte sleutels of projecten.
const TOKEN = "bpi_" + "A".repeat(43);
const SERVER_KEY = "sb_secret_FICTIEF_testsleutel";
const env = { supabaseUrl: "https://fictief.supabase.example", serverKey: SERVER_KEY };
const item = { company: "Testsalon", location: "Paramaribo", service_fit: "booking", fit_reason: "Fictieve aanleiding voor test.",
  source_url: "https://voorbeeld.example/x", source_checked_on: "2026-12-11", contact: { email: "info@voorbeeld.example" } };
const OK = { dag: "2026-12-11", ontvangen: 1, nieuw: 1, dubbel: 0, limiet: 0, resterend_vandaag: 9 };

type Call = { url: string; init: RequestInit };
function fakeRpc(status: number, body: unknown) {
  const calls: Call[] = [];
  const f = (async (url: string, init: RequestInit) => { calls.push({ url, init }); return new Response(JSON.stringify(body), { status }); }) as unknown as typeof fetch;
  return { f, calls };
}
const req = (body: unknown, headers: Record<string, string> = {}, method = "POST") =>
  new Request("https://fictief.supabase.example/functions/v1/prospect-intake", {
    method, body: method === "POST" ? (typeof body === "string" ? body : JSON.stringify(body)) : undefined,
    headers: { Authorization: `Bearer ${TOKEN}`, "Content-Type": "application/json", ...headers },
  });

test("edge: serversleutel uit SUPABASE_SECRET_KEYS.default, anders legacy SUPABASE_SERVICE_ROLE_KEY", () => {
  expect(serverKeyFrom((n) => ({ SUPABASE_SECRET_KEYS: '{"default":"sb_secret_a"}', SUPABASE_SERVICE_ROLE_KEY: "legacy" } as Record<string, string>)[n])).toBe("sb_secret_a");
  expect(serverKeyFrom((n) => ({ SUPABASE_SECRET_KEYS: "kapot", SUPABASE_SERVICE_ROLE_KEY: "legacy" } as Record<string, string>)[n])).toBe("legacy");
  expect(serverKeyFrom(() => undefined)).toBeNull();
});

test("edge: 401 zonder of met verkeerd gevormde sleutel, zonder de database te raken", async () => {
  const { f, calls } = fakeRpc(200, OK);
  for (const h of [{ Authorization: "" }, { Authorization: "Bearer geen-sleutel" }, { Authorization: `Basic ${TOKEN}` }]) {
    const r = await handle(req({ prospects: [item] }, h), env, f);
    expect(r.status).toBe(401);
    expect(r.headers.get("www-authenticate")).toContain("Bearer");
    expect(await r.json()).toEqual({ ok: false, fout: "niet_geautoriseerd" });
  }
  expect((await handle(req(null, {}, "GET"), env, f)).status).toBe(405);
  expect(calls).toHaveLength(0);
});

test("edge: roept uitsluitend de vaste RPC aan, met de serversleutel alleen als apikey naar het eigen project", async () => {
  const { f, calls } = fakeRpc(200, { ...OK, extra: "lek" });
  const r = await handle(req({ prospects: [item] }), env, f);
  expect(r.status).toBe(200);
  const text = await r.text();
  expect(JSON.parse(text)).toEqual({ ok: true, ...OK });
  expect(text).not.toContain(SERVER_KEY);
  expect(text).not.toContain("lek");
  expect(calls).toHaveLength(1);
  expect(calls[0].url).toBe("https://fictief.supabase.example/rest/v1/rpc/intake_prospects");
  const h = calls[0].init.headers as Record<string, string>;
  expect(h.apikey).toBe(SERVER_KEY);
  expect(h.Authorization).toBeUndefined(); // nieuwe sb_secret-sleutel niet als Bearer
  expect(JSON.parse(String(calls[0].init.body))).toEqual({ p_token: TOKEN, p_items: [item] });
  // Legacy service_role-JWT gaat ook als Bearer
  const legacy = fakeRpc(200, OK);
  await handle(req({ prospects: [item] }), { ...env, serverKey: "eyFICTIEF.legacy.jwt" }, legacy.f);
  expect((legacy.calls[0].init.headers as Record<string, string>).Authorization).toBe("Bearer eyFICTIEF.legacy.jwt");
});

test("edge: RPC-fouten worden vaste antwoorden; onverwachte tellingen worden niet doorgegeven", async () => {
  expect((await handle(req({ prospects: [item] }), env, fakeRpc(401, { code: "28000", message: "unauthorized" }).f)).status).toBe(401);
  const inv = await handle(req({ prospects: [item] }), env, fakeRpc(400, { code: "22023", message: "invalid_item 0", details: "geheim" }).f);
  expect(inv.status).toBe(422);
  expect(await inv.json()).toEqual({ ok: false, fout: "ongeldig" });
  const err = await handle(req({ prospects: [item] }), env, fakeRpc(500, { code: "XX000", message: "intern detail" }).f);
  expect(await err.json()).toEqual({ ok: false, fout: "serverfout" });
  expect((await handle(req({ prospects: [item] }), env, fakeRpc(200, { ...OK, nieuw: "veel" }).f)).status).toBe(500);
  expect((await handle(req({ prospects: [item] }), null, fakeRpc(200, OK).f)).status).toBe(500);
});

test("edge: strikt bodyformaat en beperkt verzoek; bij ongeldige body eerst sleutelcontrole", async () => {
  const valid = fakeRpc(400, { code: "22023" }); // sleutel geldig, lege lijst → invalid_batch
  for (const b of [[item], { prospects: [] }, { prospects: [item], workspace_id: "x" }, { prospects: Array(11).fill(item) }, { prospects: ["x"] }]) {
    const r = await handle(req(b), env, valid.f);
    expect(r.status, JSON.stringify(b).slice(0, 40)).toBe(422);
    expect(await r.json()).toEqual({ ok: false, fout: "ongeldig" });
  }
  expect(valid.calls.every((c) => JSON.parse(String(c.init.body)).p_items.length === 0)).toBe(true);
  expect((await handle(req("{kapot"), env, valid.f)).status).toBe(400);
  expect((await handle(req("{kapot"), env, fakeRpc(401, { code: "28000" }).f)).status).toBe(401);
  expect((await handle(req({ prospects: [item] }, { "Content-Type": "text/plain" }), env, valid.f)).status).toBe(415);
  expect((await handle(req({ prospects: [{ ...item, fit_reason: "x".repeat(33_000) }] }), env, valid.f)).status).toBe(413);
});

afterEach(() => { vi.unstubAllEnvs(); });

test("Vercel runIntake: roept de Edge Function aan met dezelfde beperkte bearer en mapt alleen bekende status/tellingen", async () => {
  vi.stubEnv("COCKPIT_DEMO", "");
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://fictief.supabase.example/");
  const calls: Call[] = [];
  const f = (status: number, body: unknown) => (async (url: string, init: RequestInit) => { calls.push({ url, init }); return new Response(JSON.stringify(body), { status }); }) as unknown as typeof fetch;
  expect(await runIntake(TOKEN, [], f(200, { ok: true, ...OK, extra: 1 }))).toEqual({ kind: "ok", result: OK });
  expect(calls[0].url).toBe(edgeIntakeUrl("https://fictief.supabase.example"));
  expect(calls[0].url).toBe("https://fictief.supabase.example/functions/v1/prospect-intake");
  expect(calls[0].init.headers).toEqual({ Authorization: `Bearer ${TOKEN}`, "Content-Type": "application/json" });
  expect(JSON.parse(String(calls[0].init.body))).toEqual({ prospects: [] });
  expect(await runIntake(TOKEN, [], f(401, {}))).toEqual({ kind: "unauthorized" });
  expect(await runIntake(TOKEN, [], f(422, {}))).toEqual({ kind: "invalid" });
  expect(await runIntake(TOKEN, [], f(503, {}))).toEqual({ kind: "error" });
  expect(await runIntake(TOKEN, [], f(200, { ok: true, dag: "x" }))).toEqual({ kind: "error" });
  const boom = (async () => { throw new Error("netwerk"); }) as unknown as typeof fetch;
  expect(await runIntake(TOKEN, [], boom)).toEqual({ kind: "error" });
  expect(pickIntakeResult({ ok: false })).toBeNull();
});

test("edge: run met nul prospects en verslag gaat naar de RPC (p_report); verslag zonder object is ongeldig", async () => {
  const verslag = { focus: { bron: "Instagram-bedrijfsprofielen", wijk: "Centrum", branche: "Barbershops" }, overgeslagen: 4, bronproblemen: [{ bron: "gids.example", reden: "niet_bereikbaar" }] };
  const zero = { dag: "2026-12-14", ontvangen: 0, nieuw: 0, dubbel: 0, limiet: 0, resterend_vandaag: 10 };
  const rpc = fakeRpc(200, zero);
  const r = await handle(req({ prospects: [], verslag }), env, rpc.f);
  expect(r.status).toBe(200);
  expect(await r.json()).toEqual({ ok: true, ...zero });
  expect(JSON.parse(String(rpc.calls[0].init.body))).toEqual({ p_token: TOKEN, p_items: [], p_report: verslag });
  // Geen verslag-object: eerst sleutelcontrole (zonder verslag), dan 422; er wordt niets vastgelegd.
  const check = fakeRpc(400, { code: "22023" });
  for (const b of [{ prospects: [], verslag: "x" }, { prospects: [], verslag: [] }]) {
    expect((await handle(req(b), env, check.f)).status).toBe(422);
  }
  expect(check.calls.every((c) => !("p_report" in JSON.parse(String(c.init.body))))).toBe(true);
});
