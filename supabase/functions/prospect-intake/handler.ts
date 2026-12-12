// Supabase Edge Function "prospect-intake": eigen bearer-authenticatie met het bpi_-token (geen JWT, daarom
// verify_jwt = false voor alleen deze functie). Voert uitsluitend de vaste RPC public.intake_prospects uit, met de
// ingebouwde serversleutel van dit Supabase-project. Die sleutel verlaat de functie nooit: niet in een response,
// niet in een log en alleen naar `${SUPABASE_URL}/rest/v1/rpc/intake_prospects`.
// Geen afhankelijkheden en geen Deno-globals hier, zodat dit los te testen is (tests/data/edge-intake.test.ts).

export type EdgeEnv = { supabaseUrl: string; serverKey: string };

const TOKEN_RE = /^bpi_[A-Za-z0-9_-]{43}$/;
const MAX_BYTES = 32_000;
const MAX_ITEMS = 10;
const COUNTS = ["ontvangen", "nieuw", "dubbel", "limiet", "resterend_vandaag"] as const;
const DAY_RE = /^\d{4}-\d{2}-\d{2}$/;

const HEADERS = { "Content-Type": "application/json", "Cache-Control": "no-store" };
const reply = (status: number, body: Record<string, unknown>, extra: Record<string, string> = {}) =>
  new Response(JSON.stringify(body), { status, headers: { ...HEADERS, ...extra } });
// Vaste, geanonimiseerde antwoorden
const R = {
  unauthorized: () => reply(401, { ok: false, fout: "niet_geautoriseerd" }, { "WWW-Authenticate": 'Bearer realm="prospect-intake"' }),
  method: () => reply(405, { ok: false, fout: "alleen_post" }, { Allow: "POST" }),
  type: () => reply(415, { ok: false, fout: "content_type_json_vereist" }),
  big: () => reply(413, { ok: false, fout: "te_groot" }),
  json: () => reply(400, { ok: false, fout: "ongeldige_json" }),
  invalid: () => reply(422, { ok: false, fout: "ongeldig" }),
  error: () => reply(500, { ok: false, fout: "serverfout" }),
};

/** Ingebouwde serversleutel: SUPABASE_SECRET_KEYS.default (nieuw), anders SUPABASE_SERVICE_ROLE_KEY (legacy). */
export function serverKeyFrom(get: (name: string) => string | undefined): string | null {
  const raw = get("SUPABASE_SECRET_KEYS");
  if (raw) {
    try {
      const k = (JSON.parse(raw) as Record<string, unknown>).default;
      if (typeof k === "string" && k) return k;
    } catch { /* val terug op legacy */ }
  }
  return get("SUPABASE_SERVICE_ROLE_KEY") || null;
}

type Rpc = { kind: "ok"; body: Record<string, unknown> } | { kind: "unauthorized" | "invalid" | "error" };

async function callRpc(env: EdgeEnv, token: string, items: unknown[], report: unknown, fetcher: typeof fetch): Promise<Rpc> {
  // Nieuwe secret keys (sb_secret_…) alleen als apikey; een legacy service_role-JWT ook als Bearer.
  const auth: Record<string, string> = { apikey: env.serverKey };
  if (!env.serverKey.startsWith("sb_")) auth.Authorization = `Bearer ${env.serverKey}`;
  let res: Response;
  try {
    res = await fetcher(`${env.supabaseUrl.replace(/\/+$/, "")}/rest/v1/rpc/intake_prospects`, {
      method: "POST", redirect: "error", signal: AbortSignal.timeout(15_000),
      headers: { ...auth, "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify(report === undefined ? { p_token: token, p_items: items } : { p_token: token, p_items: items, p_report: report }),
    });
  } catch {
    return { kind: "error" };
  }
  const data = (await res.json().catch(() => null)) as Record<string, unknown> | null;
  if (res.ok && data && typeof data === "object") return { kind: "ok", body: data };
  const code = typeof data?.code === "string" ? data.code : "";
  if (code === "28000") return { kind: "unauthorized" };
  if (code.startsWith("22")) return { kind: "invalid" };
  return { kind: "error" };
}

type Body = { prospects: Record<string, unknown>[]; verslag?: Record<string, unknown> };
const isObj = (v: unknown): v is Record<string, unknown> => v !== null && typeof v === "object" && !Array.isArray(v);

/**
 * Licht vormcontrole; de RPC valideert elk veld volledig en strikt. Een lege lijst mag alleen samen met een
 * verslag (run met nul aangeleverde prospects).
 */
function shapeOk(body: unknown): body is Body {
  if (!isObj(body)) return false;
  const keys = Object.keys(body);
  const list = body.prospects;
  const report = body.verslag;
  return keys.every((k) => k === "prospects" || k === "verslag") && Array.isArray(list) && list.length <= MAX_ITEMS
    && list.every(isObj) && (report === undefined || isObj(report)) && (list.length >= 1 || report !== undefined);
}

export async function handle(req: Request, env: EdgeEnv | null, fetcher: typeof fetch = fetch): Promise<Response> {
  if (req.method !== "POST") return R.method();
  const auth = req.headers.get("authorization") ?? "";
  const token = auth.startsWith("Bearer ") ? auth.slice(7).trim() : "";
  if (!TOKEN_RE.test(token)) return R.unauthorized();
  if (!env) return R.error();
  if (!(req.headers.get("content-type") ?? "").toLowerCase().startsWith("application/json")) return R.type();
  if (Number(req.headers.get("content-length") ?? 0) > MAX_BYTES) return R.big();
  const raw = await req.text();
  if (new TextEncoder().encode(raw).byteLength > MAX_BYTES) return R.big();

  let body: unknown;
  let parsed = true;
  try { body = JSON.parse(raw); } catch { parsed = false; }
  const good = parsed && shapeOk(body);

  // Bij een ongeldig verzoek eerst de sleutel controleren (lege lijst slaat niets op), zodat onbevoegden altijd 401 zien.
  const r = await callRpc(env, token, good ? (body as Body).prospects : [], good ? (body as Body).verslag : undefined, fetcher);
  if (r.kind === "unauthorized") return R.unauthorized();
  if (!good) return r.kind === "error" ? R.error() : parsed ? R.invalid() : R.json();
  if (r.kind !== "ok") return r.kind === "invalid" ? R.invalid() : R.error();

  // Alleen bekende tellingen terug, met gecontroleerde types.
  const out: Record<string, unknown> = { ok: true };
  if (typeof r.body.dag !== "string" || !DAY_RE.test(r.body.dag)) return R.error();
  out.dag = r.body.dag;
  for (const k of COUNTS) {
    const v = r.body[k];
    if (typeof v !== "number" || !Number.isInteger(v) || v < 0 || v > MAX_ITEMS) return R.error();
    out[k] = v;
  }
  return reply(200, out);
}
