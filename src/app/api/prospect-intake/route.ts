import { NextResponse } from "next/server";
import { addDays, format, parseISO } from "date-fns";
import { runIntake } from "@/data/intake";
import { INTAKE_MAX_BYTES, INTAKE_MAX_CHECK_AGE_DAYS, INTAKE_TOKEN_RE, IntakeRequest, intakeIssues } from "@/lib/intake";
import { localDay } from "@/lib/today";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const json = (status: number, body: Record<string, unknown>, extra: Record<string, string> = {}) =>
  NextResponse.json(body, { status, headers: { "Cache-Control": "no-store", ...extra } });
const unauthorized = () => json(401, { ok: false, fout: "niet_geautoriseerd" }, { "WWW-Authenticate": 'Bearer realm="prospect-intake"' });

/**
 * Alleen toevoegen: nieuwe prospects in de pipeline onder Nieuw, voor de werkruimte van de sleutel.
 * Geeft uitsluitend tellingen terug; nooit bestaande contactgegevens. Contract: docs/prospect-intake.md.
 * Vaste ingang; productie stuurt door naar de Supabase Edge Function prospect-intake (zie runIntake).
 */
export async function POST(req: Request) {
  const auth = req.headers.get("authorization") ?? "";
  const token = auth.startsWith("Bearer ") ? auth.slice(7).trim() : "";
  if (!INTAKE_TOKEN_RE.test(token)) return unauthorized();

  if (!(req.headers.get("content-type") ?? "").toLowerCase().startsWith("application/json")) {
    return json(415, { ok: false, fout: "content_type_json_vereist" });
  }
  if (Number(req.headers.get("content-length") ?? 0) > INTAKE_MAX_BYTES) return json(413, { ok: false, fout: "te_groot" });
  const raw = await req.text();
  if (new TextEncoder().encode(raw).byteLength > INTAKE_MAX_BYTES) return json(413, { ok: false, fout: "te_groot" });

  let body: unknown;
  try {
    body = JSON.parse(raw);
  } catch {
    body = undefined;
  }
  const parsed = body === undefined ? null : IntakeRequest.safeParse(body);
  const today = localDay(new Date());
  const oldest = format(addDays(parseISO(today), -INTAKE_MAX_CHECK_AGE_DAYS), "yyyy-MM-dd");
  const dateIssues = parsed?.success
    ? parsed.data.prospects.flatMap((p, index) => (p.source_checked_on > today || p.source_checked_on < oldest
      ? [{ index, veld: "source_checked_on", reden: `Controledatum tussen ${oldest} en ${today}` }] : []))
    : [];

  if (!parsed?.success || dateIssues.length) {
    // Eerst de sleutel controleren (zonder iets op te slaan), zodat een onbekende aanvrager altijd 401 krijgt.
    const check = await runIntake(token, []);
    if (check.kind === "unauthorized") return unauthorized();
    if (check.kind === "error") return json(500, { ok: false, fout: "serverfout" });
    if (body === undefined) return json(400, { ok: false, fout: "ongeldige_json" });
    return json(422, { ok: false, fout: "ongeldig", details: parsed && !parsed.success ? intakeIssues(parsed.error) : dateIssues });
  }

  const out = await runIntake(token, parsed.data.prospects, fetch, parsed.data.verslag);
  if (out.kind === "unauthorized") return unauthorized();
  if (out.kind === "invalid") return json(422, { ok: false, fout: "ongeldig", details: [] });
  if (out.kind === "error") return json(500, { ok: false, fout: "serverfout" });
  return json(200, { ok: true, ...out.result });
}
