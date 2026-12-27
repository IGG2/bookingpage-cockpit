import { PGlite } from "@electric-sql/pglite";
import { readFileSync, readdirSync } from "node:fs";
import { beforeAll, expect, test } from "vitest";
import { createHash } from "node:crypto";
import { PHONE_CASES } from "@/lib/phone";
import { WEBSITE_CASES } from "@/lib/intake";

const TABLES = [
  "workspaces", "workspace_members", "contacts", "deals", "touchpoints", "projects",
  "payments", "subscriptions", "fx_rates", "goals", "routine_checks", "notes",
  "tasks", "project_ai_runs", "outreach_agent_settings", "outreach_enrollments", "outreach_deliveries", "outreach_optouts",
];
let db: PGlite;

/** Migraties in de volgorde waarin Supabase ze toepast: op bestandsnaam (versie). */
const migrationFiles = () => readdirSync("supabase/migrations").filter((f) => f.endsWith(".sql")).sort();

beforeAll(async () => {
  db = new PGlite();
  // Minimale Supabase-stub: auth-schema, auth.uid() en de rol authenticated.
  await db.exec(`
    create schema auth;
    create table auth.users (id uuid primary key);
    create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
    create role authenticated;
    create role anon;
    create role service_role bypassrls;
  `);
  for (const f of migrationFiles()) await db.exec(readFileSync(`supabase/migrations/${f}`, "utf8"));
});

test("alle tabellen bestaan met RLS aan", async () => {
  const r = await db.query<{ relname: string; relrowsecurity: boolean }>(
    `select relname, relrowsecurity from pg_class where relnamespace = 'public'::regnamespace and relkind = 'r'`,
  );
  const map = Object.fromEntries(r.rows.map((x) => [x.relname, x.relrowsecurity]));
  for (const t of TABLES) expect(map[t], t).toBe(true);
});

test("elke datatabel heeft workspace_id not null", async () => {
  for (const t of TABLES.filter((t) => t !== "workspaces")) {
    const r = await db.query<{ is_nullable: string }>(
      `select is_nullable from information_schema.columns where table_name = $1 and column_name = 'workspace_id'`, [t],
    );
    expect(r.rows[0]?.is_nullable, t).toBe("NO");
  }
});

test("RLS: gebruiker ziet alleen eigen workspace", async () => {
  const a = "00000000-0000-0000-0000-00000000000a", b = "00000000-0000-0000-0000-00000000000b";
  await db.exec(`
    insert into auth.users values ('${a}'), ('${b}');
    insert into workspaces (id, name) values ('10000000-0000-0000-0000-000000000001','A'), ('10000000-0000-0000-0000-000000000002','B');
    insert into workspace_members (workspace_id, user_id) values ('10000000-0000-0000-0000-000000000001','${a}'), ('10000000-0000-0000-0000-000000000002','${b}');
    insert into contacts (workspace_id, name) values ('10000000-0000-0000-0000-000000000001','Salon A'), ('10000000-0000-0000-0000-000000000002','Salon B');
  `);
  await db.exec(`set role authenticated; select set_config('request.jwt.claim.sub', '${a}', false);`);
  const r = await db.query<{ name: string }>(`select name from contacts`);
  await db.exec(`reset role;`);
  expect(r.rows.map((x) => x.name)).toEqual(["Salon A"]);
});

test("geld als integer centen met valuta-enum", async () => {
  await expect(db.exec(`insert into payments (workspace_id, amount_cents, currency, type, status, date)
    values ('10000000-0000-0000-0000-000000000001', 100, 'EUR', 'aanbetaling', 'verwacht', '2026-12-01')`)).rejects.toThrow();
});

test("opdrachten blijven binnen de workspace en overleven het verwijderen van een project", async () => {
  const user = "00000000-0000-0000-0000-000000000101";
  const own = "10000000-0000-0000-0000-000000000101";
  const other = "10000000-0000-0000-0000-000000000102";
  const project = "20000000-0000-0000-0000-000000000101";
  await db.exec(`
    insert into auth.users values ('${user}');
    insert into workspaces (id, name) values ('${own}', 'Eigen'), ('${other}', 'Ander');
    insert into workspace_members values ('${own}', '${user}');
    insert into projects (id, workspace_id, name) values ('${project}', '${own}', 'Salon');
    insert into tasks (workspace_id, project_id, title, workstream) values ('${own}', '${project}', 'Eigentest', 'klantwerk');
    insert into tasks (workspace_id, title, workstream) values ('${other}', 'Ander', 'beheer');
  `);
  await expect(db.exec(`insert into tasks (workspace_id, project_id, title, workstream)
    values ('${other}', '${project}', 'Verkeerde koppeling', 'beheer')`)).rejects.toThrow(/foreign key/);

  await db.exec(`set role authenticated; select set_config('request.jwt.claim.sub', '${user}', false);`);
  try {
    const ownTasks = await db.query<{ title: string }>("select title from tasks");
    expect(ownTasks.rows).toEqual([{ title: "Eigentest" }]);
    await expect(db.exec(`insert into tasks (workspace_id, title, workstream)
      values ('${other}', 'Ander', 'beheer')`)).rejects.toThrow(/row-level security/);
    const updated = await db.query<{ title: string }>("update tasks set status = 'afgerond' returning title");
    expect(updated.rows).toEqual([{ title: "Eigentest" }]);
  } finally {
    await db.exec("reset role");
  }

  await db.exec(`delete from projects where id = '${project}'`);
  const retained = await db.query("select workspace_id, project_id, status from tasks where title = 'Eigentest'");
  expect(retained.rows).toEqual([{ workspace_id: own, project_id: null, status: "afgerond" }]);
});

test("anon mag de hulpfuncties niet aanroepen", async () => {
  await db.exec(`set role anon`);
  try {
    await expect(db.query(`select ensure_workspace()`)).rejects.toThrow(/permission denied/);
    await expect(db.query(`select is_member('10000000-0000-0000-0000-000000000001')`)).rejects.toThrow(/permission denied/);
  } finally {
    await db.exec(`reset role`);
  }
});

test("ingelogde gebruiker mag ensure_workspace wel aanroepen", async () => {
  const c = "00000000-0000-0000-0000-00000000000c";
  await db.exec(`insert into auth.users values ('${c}'); set role authenticated; select set_config('request.jwt.claim.sub', '${c}', false);`);
  const r = await db.query<{ ensure_workspace: string }>(`select ensure_workspace()`);
  await db.exec(`reset role`);
  expect(r.rows[0].ensure_workspace).toMatch(/^[0-9a-f-]{36}$/);
});

test("migratieversies zijn uniek en volgen de live historie", () => {
  const files = migrationFiles();
  const versions = files.map((f) => f.split("_")[0]);
  expect(new Set(versions).size).toBe(versions.length);
  // Zoals geregistreerd op live Supabase (list_migrations).
  expect(files).toEqual([
    "20261211173019_init.sql",
    "20261211173029_tasks.sql",
    "20261211174705_rpc_grants.sql",
    "20261211184111_prospect_import.sql",
    "20261211193244_prospect_intake.sql",
    "20261212010447_pipeline_stages.sql",
    "20261212010919_pipeline_prospects.sql",
    "20261212171139_werkbaar_maandag.sql",
    "20261214132238_outreach_agent.sql",
    "20261214133729_booking_pitch.sql",
    "20261215133029_sales_workspace.sql",
    "20261227150000_project_ai_runs.sql",
  ]);
  expect([...versions].sort()).toEqual(versions);
});

// ── Prospect-import ─────────────────────────────────────────────────────────

test("normalize_phone in SQL geeft exact hetzelfde als de TypeScript-versie", async () => {
  for (const [raw, expected] of PHONE_CASES) {
    const r = await db.query<{ p: string | null }>("select public.normalize_phone($1) as p", [raw]);
    expect(r.rows[0].p, JSON.stringify(raw)).toBe(expected);
  }
});

const asUser = async <T>(user: string, fn: () => Promise<T>) => {
  await db.exec(`set role authenticated; select set_config('request.jwt.claim.sub', '${user}', false);`);
  try { return await fn(); } finally { await db.exec("reset role"); }
};
const row = (n: number, p: Record<string, unknown> = {}) => ({
  source_id: `FX${String(n).padStart(3, "0")}`, name: `Fictieve Salon ${n}`, phone: `+597 555 0${String(n).padStart(3, "0")}`,
  phone_e164: `+5975550${String(n).padStart(3, "0")}`, industry: "Nagels", location: null, priority: "B", pitch: null,
  source_status: "Nog te benaderen", source_phase: null, source_note: null, stage: "nieuw", service: "booking",
  next_action: "Eerste bericht sturen", next_action_date: "2026-12-14", ...p,
});
const importAs = (user: string, ws: string, rows: unknown[]) =>
  asUser(user, async () => (await db.query<{ r: { inserted: number; existing: number } }>(
    "select public.import_prospects($1, $2::jsonb) as r", [ws, JSON.stringify(rows)])).rows[0].r);

const U1 = "00000000-0000-0000-0000-000000000201", U2 = "00000000-0000-0000-0000-000000000202";
const W1 = "10000000-0000-0000-0000-000000000201", W2 = "10000000-0000-0000-0000-000000000202";

test("import_prospects: nieuw, herimport zonder dubbelen, handmatige opvolging blijft", async () => {
  await db.exec(`
    insert into auth.users values ('${U1}'), ('${U2}');
    insert into workspaces (id, name) values ('${W1}', 'Prospects 1'), ('${W2}', 'Prospects 2');
    insert into workspace_members values ('${W1}', '${U1}'), ('${W2}', '${U2}');
  `);
  expect(await importAs(U1, W1, [row(1), row(2, { source_status: "Benaderd", stage: "benaderd" })])).toEqual({ inserted: 2, existing: 0 });

  // Handmatige wijziging in Cockpit
  await db.exec(`update deals set stage = 'gesprek', next_action = 'Demo tonen', next_action_date = '2026-12-20'
    where contact_id = (select id from contacts where workspace_id = '${W1}' and source_id = 'FX001')`);
  await db.exec(`update contacts set priority = 'A' where workspace_id = '${W1}' and source_id = 'FX001'`);

  // Herimport: zelfde rijen (andere notatie van het nummer, gewijzigde bronvelden) + één nieuwe
  const again = await importAs(U1, W1, [
    row(1, { phone: "555-0001", phone_e164: "+5975550001", stage: "nieuw", priority: "C", next_action_date: "2026-12-01", pitch: "Nieuw aanhaakpunt" }),
    row(2), row(3),
  ]);
  expect(again).toEqual({ inserted: 1, existing: 2 });

  const contacts = await db.query<{ n: number }>(`select count(*)::int as n from contacts where workspace_id = '${W1}'`);
  const deals = await db.query<{ n: number }>(`select count(*)::int as n from deals where workspace_id = '${W1}'`);
  expect([contacts.rows[0].n, deals.rows[0].n]).toEqual([3, 3]);
  const kept = await db.query(`select d.stage, d.next_action, d.next_action_date::text as date, c.priority, c.pitch
    from deals d join contacts c on c.id = d.contact_id where c.workspace_id = '${W1}' and c.source_id = 'FX001'`);
  expect(kept.rows[0]).toEqual({ stage: "gesprek", next_action: "Demo tonen", date: "2026-12-20", priority: "A", pitch: "Nieuw aanhaakpunt" });
});

test("import_prospects: herkent op bron-ID als het nummer is gewijzigd (hoofdletterongevoelig)", async () => {
  expect(await importAs(U1, W1, [row(2, { source_id: "fx002", phone: "+597 555 0222", phone_e164: "+5975550222" })]))
    .toEqual({ inserted: 0, existing: 1 });
});

test("import_prospects: per werkruimte gescheiden, en geen toegang tot een andere werkruimte", async () => {
  // Zelfde nummers in een andere werkruimte zijn daar gewoon nieuw.
  expect(await importAs(U2, W2, [row(1)])).toEqual({ inserted: 1, existing: 0 });
  await expect(importAs(U2, W1, [row(9)])).rejects.toThrow(/Geen toegang/);
  const w1 = await asUser(U2, async () => (await db.query(`select id from contacts where workspace_id = '${W1}'`)).rows);
  expect(w1).toEqual([]);
  const own = await asUser(U1, async () => (await db.query<{ workspace_id: string }>("select distinct workspace_id from contacts")).rows);
  expect(own.map((r) => r.workspace_id)).toEqual([W1]);
});

test("import_prospects: atomair — één ongeldige rij en er wordt niets opgeslagen", async () => {
  const before = await db.query<{ n: number }>(`select count(*)::int as n from contacts where workspace_id = '${W1}'`);
  await expect(importAs(U1, W1, [row(4), row(5, { phone_e164: "+5975550999" })])).rejects.toThrow(/Ongeldige importrij/);
  await expect(importAs(U1, W1, [row(6), row(7, { stage: "onbekend" })])).rejects.toThrow();
  const after = await db.query<{ n: number }>(`select count(*)::int as n from contacts where workspace_id = '${W1}'`);
  expect(after.rows[0].n).toBe(before.rows[0].n);
});

test("anon mag import_prospects en normalize_phone niet aanroepen", async () => {
  await db.exec("set role anon");
  try {
    await expect(db.query(`select public.import_prospects('${W1}', '[]'::jsonb)`)).rejects.toThrow(/permission denied/);
    await expect(db.query("select public.normalize_phone('555 0101')")).rejects.toThrow(/permission denied/);
  } finally {
    await db.exec("reset role");
  }
});

test("phone_e164 komt altijd uit phone; uniek per werkruimte", async () => {
  await db.exec(`insert into contacts (workspace_id, name, phone, phone_e164) values ('${W2}', 'Handmatig', '555 0150', '+1999')`);
  const r = await db.query<{ phone_e164: string }>(`select phone_e164 from contacts where workspace_id = '${W2}' and name = 'Handmatig'`);
  expect(r.rows[0].phone_e164).toBe("+5975550150");
  await expect(db.exec(`insert into contacts (workspace_id, name, phone) values ('${W2}', 'Dubbel', '+597 555 0150')`)).rejects.toThrow(/contacts_workspace_phone_key/);
  await db.exec(`update contacts set name = 'Handmatig 2', phone_e164 = null where workspace_id = '${W2}' and name = 'Handmatig'`);
  const kept = await db.query<{ phone_e164: string }>(`select phone_e164 from contacts where workspace_id = '${W2}' and name = 'Handmatig 2'`);
  expect(kept.rows[0].phone_e164).toBe("+5975550150");
});

test("won_at: gezet bij gewonnen, blijft bij ander bijwerken, weg bij teruggaan", async () => {
  const id = (await db.query<{ id: string }>(`select d.id from deals d join contacts c on c.id = d.contact_id
    where c.workspace_id = '${W1}' and c.source_id = 'FX003'`)).rows[0].id;
  const wonAt = async () => (await db.query<{ w: string | null }>(`select won_at::text as w from deals where id = '${id}'`)).rows[0].w;
  expect(await wonAt()).toBeNull();
  await db.exec(`update deals set stage = 'gewonnen' where id = '${id}'`);
  const first = await wonAt();
  expect(first).not.toBeNull();
  await db.exec(`update deals set next_action = 'Intake plannen', won_at = '2000-01-01' where id = '${id}'`);
  expect(await wonAt()).toBe(first);
  await db.exec(`update deals set stage = 'offerte' where id = '${id}'`);
  expect(await wonAt()).toBeNull();
});

// ── Prospect-intake (geplande Claude-taak) ─────────────────────────────────

const U3 = "00000000-0000-0000-0000-000000000301", U4 = "00000000-0000-0000-0000-000000000302";
const W3 = "10000000-0000-0000-0000-000000000301", W4 = "10000000-0000-0000-0000-000000000302";
// Fictieve testsleutels (geen echte geheimen)
const TOKEN3 = "bpi_" + "A".repeat(43), TOKEN4 = "bpi_" + "B".repeat(43), REVOKED = "bpi_" + "C".repeat(43), TOKEN5 = "bpi_" + "E".repeat(43);
const sha = (t: string) => createHash("sha256").update(t).digest("hex");
const today = async () => (await db.query<{ d: string }>("select ((now() at time zone 'America/Paramaribo')::date)::text as d")).rows[0].d;
const item = (n: number, p: Record<string, unknown> = {}, contact: Record<string, unknown> = { phone: `+597 555 1${String(n).padStart(3, "0")}`, whatsapp: true }) => ({
  company: `Fictieve Intake Salon ${n}`, industry: "Nagelstudio", location: "Paramaribo", service_fit: "booking",
  fit_reason: "Boekt nu alleen via DM; geen online agenda zichtbaar.", source_url: `https://voorbeeld.example/salon-${n}`,
  source_checked_on: TODAY, contact, ...p,
});
let TODAY = "";
/** Zoals in productie: alleen de Edge Function (service_role) roept de intake-RPC aan. */
const intake = async (token: string | null, items: unknown) => {
  await db.exec("set role service_role");
  try {
    return (await db.query<{ r: Record<string, number | string> }>("select public.intake_prospects($1, $2::jsonb) as r", [token, JSON.stringify(items)])).rows[0].r;
  } finally {
    await db.exec("reset role");
  }
};
const count = async (table: string, ws: string, extra = "") =>
  (await db.query<{ n: number }>(`select count(*)::int as n from ${table} where workspace_id = '${ws}' ${extra}`)).rows[0].n;

test("intake: setup sleutels per werkruimte", async () => {
  TODAY = await today();
  await db.exec(`
    insert into auth.users values ('${U3}'), ('${U4}');
    insert into workspaces (id, name) values ('${W3}', 'Intake 3'), ('${W4}', 'Intake 4');
    insert into workspace_members values ('${W3}', '${U3}'), ('${W4}', '${U4}');
    insert into intake_keys (workspace_id, key_prefix, key_hash) values
      ('${W3}', 'bpi_AAAAAA', '${sha(TOKEN3)}'), ('${W4}', 'bpi_BBBBBB', '${sha(TOKEN4)}');
    insert into intake_keys (workspace_id, key_prefix, key_hash, revoked_at) values ('${W3}', 'bpi_CCCCCC', '${sha(REVOKED)}', now());
  `);
  // Maximaal één actieve sleutel per werkruimte
  await expect(db.exec(`insert into intake_keys (workspace_id, key_prefix, key_hash) values ('${W3}', 'bpi_DDDDDD', '${sha("x")}')`)).rejects.toThrow(/intake_keys_one_active/);
});

test("intake 401: geen, ongeldige, onbekende of ingetrokken sleutel", async () => {
  for (const t of [null, "", "geheim", "bpi_kort", "bpi_" + "Z".repeat(43), REVOKED]) {
    await expect(intake(t, [item(1)]), String(t)).rejects.toThrow(/unauthorized/);
  }
  expect(await count("contacts", W3)).toBe(0);
});

test("intake: nieuw in de werkruimte van de sleutel, fase Nieuw door Cockpit, bron en aanleiding bewaard; alleen tellingen terug", async () => {
  const r = await intake(TOKEN3, [
    item(1),
    item(2, { service_fit: "website" }, { email: "Info@Voorbeeld.example" }),
    item(3, {}, { phone: "555 1003" }),
    item(4, {}, { instagram: "@Fictief.Salon", website: "https://www.fictief-salon.example/boeken" }),
  ]);
  expect(r).toEqual({ dag: TODAY, ontvangen: 4, nieuw: 4, dubbel: 0, limiet: 0, resterend_vandaag: 6 });
  expect(await count("contacts", W3)).toBe(4);
  expect(await count("contacts", W4)).toBe(0);
  const rows = (await db.query<Record<string, unknown>>(`select c.name, c.phone_e164, c.whatsapp_ok, c.email, c.instagram, c.source_channel,
      c.source_url, c.source_checked_on::text as checked, c.pitch, c.origin, d.stage, d.service, d.next_action_date::text as nad
    from contacts c join deals d on d.contact_id = c.id where c.workspace_id = '${W3}' order by c.name`)).rows;
  expect(rows.map((x) => [x.name, x.stage, x.service, x.source_channel, x.whatsapp_ok])).toEqual([
    ["Fictieve Intake Salon 1", "nieuw", "booking", "whatsapp", true],
    ["Fictieve Intake Salon 2", "nieuw", "website", "mail", null],
    ["Fictieve Intake Salon 3", "nieuw", "booking", "telefoon", false],
    ["Fictieve Intake Salon 4", "nieuw", "booking", "instagram", null],
  ]);
  expect(rows[0]).toMatchObject({ phone_e164: "+5975551001", source_url: "https://voorbeeld.example/salon-1", checked: TODAY,
    pitch: "Boekt nu alleen via DM; geen online agenda zichtbaar.", origin: "intake", nad: TODAY });
  expect(rows[1].email).toBe("info@voorbeeld.example");
  expect(rows[3].instagram).toBe("fictief.salon");
});

test("intake bron/validatie: ongeldige bron, datum of contact weigert de hele batch", async () => {
  const before = await count("contacts", W3);
  const old = new Date(Date.parse(TODAY) - 31 * 86400000).toISOString().slice(0, 10);
  const future = new Date(Date.parse(TODAY) + 2 * 86400000).toISOString().slice(0, 10);
  const bad: [string, unknown][] = [
    ["relatieve bron", item(10, { source_url: "/salon" })],
    ["ftp-bron", item(10, { source_url: "ftp://voorbeeld.example/x" })],
    ["javascript-bron", item(10, { source_url: "javascript:alert(1)" })],
    ["bron met inlog", item(10, { source_url: "https://user:pw@voorbeeld.example/" })],
    ["bron zonder domein", item(10, { source_url: "https://localhost/x" })],
    ["controle te oud", item(10, { source_checked_on: old })],
    ["controle in de toekomst", item(10, { source_checked_on: future })],
    ["onbekende dienst", item(10, { service_fit: "app" })],
    ["korte aanleiding", item(10, { fit_reason: "kort" })],
    ["geen locatie", item(10, { location: "" })],
    ["geen contact", item(10, {}, {})],
    ["ongeldig nummer", item(10, {}, { phone: "+597 12" })],
    ["ongeldige e-mail", item(10, {}, { email: "geen-mail" })],
    ["onbekend veld", item(10, { stage: "gewonnen" })],
    ["onbekend contactveld", item(10, {}, { phone: "+597 555 1010", fax: "x" })],
    ["nummer als getal", item(10, {}, { phone: 5551010 })],
    ["whatsapp als tekst", item(10, {}, { phone: "+597 555 1010", whatsapp: "ja" })],
    ["e-mail null", item(10, {}, { phone: "+597 555 1010", email: null })],
    ["lege branche", item(10, { industry: " " })],
    ["bedrijfsnaam als getal", item(10, { company: 12345 })],
    ["contact als lijst", item(10, {}, [] as unknown as Record<string, unknown>)],
    ["telefoon > 40 tekens", item(10, {}, { phone: "+597 555 1010" + " ".repeat(20) + "-".repeat(10) })],
    ["dubbel @ in Instagram", item(10, {}, { instagram: "@@fictief" })],
    ["onmogelijke datum", item(10, { source_checked_on: TODAY.slice(0, 8) + "32" })],
  ];
  for (const [why, it] of bad) await expect(intake(TOKEN3, [item(11), it]), why).rejects.toThrow(/invalid_item 1/);
  await expect(intake(TOKEN3, [])).rejects.toThrow(/invalid_batch/);
  await expect(intake(TOKEN3, Array.from({ length: 11 }, (_, i) => item(20 + i)))).rejects.toThrow(/invalid_batch/);
  expect(await count("contacts", W3)).toBe(before);
});

test("intake dubbel/replay: zelfde batch nog eens, of bestaand contact, verandert niets aan contacten, deals en taken", async () => {
  // Bestaand (geïmporteerd/handmatig) contact met deal in gesprek en een taak
  await db.exec(`
    insert into contacts (id, workspace_id, name, phone) values ('30000000-0000-0000-0000-000000000301', '${W3}', 'Handmatige Salon', '+597 555 1999');
    insert into deals (workspace_id, contact_id, stage, next_action) values ('${W3}', '30000000-0000-0000-0000-000000000301', 'gesprek', 'Demo tonen');
    insert into tasks (workspace_id, title, workstream) values ('${W3}', 'Bestaande taak', 'sales');
  `);
  const snapshot = async () => (await db.query(`select c.name, c.phone, c.email, c.pitch, d.stage, d.next_action
    from contacts c join deals d on d.contact_id = c.id where c.workspace_id = '${W3}' order by c.name`)).rows;
  const before = await snapshot();
  const r = await intake(TOKEN3, [
    item(1), // replay
    item(2, {}, { email: "INFO@voorbeeld.example" }), // zelfde e-mail
    item(50, { company: "Andere Naam" }, { phone: "0555-1999", whatsapp: true }), // nummer van handmatig contact
    item(51, { company: "fictieve intake salon 3" }, { email: "nieuw@voorbeeld.example" }), // zelfde naam
    item(52, { company: "Weer Andere Naam" }, { website: "HTTPS://Fictief-Salon.example/boeken/?ref=x#top" }), // zelfde bedrijfssite
  ]);
  expect(r).toMatchObject({ nieuw: 0, dubbel: 5, limiet: 0, resterend_vandaag: 6 });
  expect(await snapshot()).toEqual(before);
  expect(await count("tasks", W3)).toBe(1);
});

test("intake daglimiet: max. 10 nieuw per dag in Paramaribo; dubbel telt niet mee; gisteren telt niet", async () => {
  // Intake van gisteren (lokale dag) telt niet mee voor vandaag
  await db.exec(`insert into contacts (workspace_id, name, origin, created_at) values
    ('${W3}', 'Gisteren 1', 'intake', ((('${TODAY}'::date - 1) + time '12:00') at time zone 'America/Paramaribo'))`);
  const a = await intake(TOKEN3, Array.from({ length: 5 }, (_, i) => item(60 + i)));
  expect(a).toMatchObject({ nieuw: 5, limiet: 0, resterend_vandaag: 1 });
  const b = await intake(TOKEN3, [item(1), ...Array.from({ length: 4 }, (_, i) => item(70 + i))]);
  expect(b).toMatchObject({ nieuw: 1, dubbel: 1, limiet: 3, resterend_vandaag: 0 });
  const c = await intake(TOKEN3, [item(80)]);
  expect(c).toMatchObject({ nieuw: 0, limiet: 1, resterend_vandaag: 0 });
  expect(await count("contacts", W3, "and origin = 'intake' and created_at > now() - interval '1 hour'")).toBe(10);
  // Andere werkruimte heeft een eigen limiet
  expect(await intake(TOKEN4, [item(90)])).toMatchObject({ nieuw: 1, resterend_vandaag: 9 });
});

test("website-normalisatie in SQL is exact gelijk aan TypeScript", async () => {
  for (const [raw, canonical, key] of WEBSITE_CASES) {
    const r = await db.query<{ c: string; k: string }>("select public.website_canonical($1) as c, public.website_key($1) as k", [raw]);
    expect(r.rows[0], raw).toEqual({ c: canonical, k: key });
  }
});

test("intake website: verschillende profielen op één domein blijven apart; zelfde bedrijfssite is dubbel", async () => {
  const r = await intake(TOKEN4, [
    item(91, {}, { website: "https://social.example/salon.een" }),
    item(92, {}, { website: "https://social.example/salon.twee" }),
  ]);
  expect(r).toMatchObject({ nieuw: 2, dubbel: 0 });
  expect(await intake(TOKEN4, [item(93, {}, { website: "https://WWW.Social.Example/salon.een/?utm=x" })])).toMatchObject({ nieuw: 0, dubbel: 1 });
  expect(await intake(TOKEN4, [item(94, {}, { website: "https://social.example/Salon.Een" })])).toMatchObject({ nieuw: 1 }); // pad exact
  const stored = await db.query<{ website: string }>(`select website from contacts where workspace_id = '${W4}' and website is not null order by website`);
  expect(stored.rows.map((x) => x.website)).toEqual(["https://social.example/Salon.Een", "https://social.example/salon.een", "https://social.example/salon.twee"]);
});

const rotate = (user: string | null, ws: string, prefix: string, hash: string) => {
  const q = () => db.query<{ id: string }>("select public.rotate_intake_key($1, $2, $3) as id", [ws, prefix, hash]);
  if (user) return asUser(user, q);
  return (async () => { await db.exec("set role anon"); try { return await q(); } finally { await db.exec("reset role"); } })();
};
const activeKeys = async (ws: string) =>
  (await db.query<{ key_prefix: string }>(`select key_prefix from intake_keys where workspace_id = '${ws}' and revoked_at is null`)).rows.map((x) => x.key_prefix);

test("rotatie: atomair rollover — oude sleutel 401, nieuwe werkt, altijd precies één actief", async () => {
  await rotate(U3, W3, "bpi_EEEEEE", sha(TOKEN5));
  expect(await activeKeys(W3)).toEqual(["bpi_EEEEEE"]);
  await expect(intake(TOKEN3, [item(95)])).rejects.toThrow(/unauthorized/);
  expect(await intake(TOKEN5, [item(95)])).toMatchObject({ ontvangen: 1 }); // W3 zit vandaag al op de limiet
});

test("rotatie: mislukte insert schakelt de werkende sleutel niet uit", async () => {
  await expect(rotate(U3, W3, "bpi_FFFFFF", "geen-hash")).rejects.toThrow(/check/);
  await expect(rotate(U3, W3, "bpi_FFFFFF", sha(TOKEN4))).rejects.toThrow(/duplicate|unique/); // hash bestaat al
  await expect(rotate(U3, W3, "fout", sha("bpi_" + "F".repeat(43)))).rejects.toThrow(/check/);
  expect(await activeKeys(W3)).toEqual(["bpi_EEEEEE"]);
  expect(await intake(TOKEN5, [item(96)])).toMatchObject({ ontvangen: 1 });
});

test("rotatie: alleen voor leden van de eigen werkruimte; anon mag niet", async () => {
  const H = sha("bpi_" + "G".repeat(43));
  await expect(rotate(U4, W3, "bpi_GGGGGG", H)).rejects.toThrow(/forbidden/);
  await expect(rotate(U3, W4, "bpi_GGGGGG", H)).rejects.toThrow(/forbidden/);
  await expect(rotate(null, W3, "bpi_GGGGGG", H)).rejects.toThrow(/permission denied/);
  expect(await activeKeys(W3)).toEqual(["bpi_EEEEEE"]);
  expect(await activeKeys(W4)).toEqual(["bpi_BBBBBB"]);
  expect(await intake(TOKEN4, [item(97)])).toMatchObject({ nieuw: 1 });
});

test("DB-intake is niet direct aanroepbaar door anon of authenticated; functie is SECURITY INVOKER", async () => {
  await db.exec("set role anon");
  try {
    await expect(db.query("select public.intake_prospects($1, $2::jsonb)", [TOKEN4, JSON.stringify([item(98)])])).rejects.toThrow(/permission denied/);
    await expect(db.query("select public.rotate_intake_key($1, 'bpi_ZZZZZZ', $2)", [W4, sha("z")])).rejects.toThrow(/permission denied/);
  } finally {
    await db.exec("reset role");
  }
  await asUser(U4, async () => {
    await expect(db.query("select public.intake_prospects($1, $2::jsonb)", [TOKEN4, JSON.stringify([item(98)])])).rejects.toThrow(/permission denied/);
  });
  const fn = await db.query<{ secdef: boolean; cfg: string[] }>("select prosecdef as secdef, proconfig as cfg from pg_proc where proname = 'intake_prospects'");
  expect(fn.rows[0]).toEqual({ secdef: false, cfg: ['search_path=""'] });
  const grants = await db.query<{ r: string }>(`select r.rolname as r from pg_roles r
    where has_function_privilege(r.oid, 'public.intake_prospects(text, jsonb, jsonb)', 'execute') and r.rolname in ('public','anon','authenticated','service_role')`);
  expect(grants.rows.map((x) => x.r)).toEqual(["service_role"]);
  // service_role leest geen andere sleutelkolommen dan nodig en kan sleutels niet aanmaken of intrekken
  await db.exec("set role service_role");
  try {
    await expect(db.query("select label from intake_keys")).rejects.toThrow(/permission denied/);
    await expect(db.exec("update intake_keys set revoked_at = now()")).rejects.toThrow(/permission denied/);
    await expect(db.exec(`insert into intake_keys (workspace_id, key_prefix, key_hash) values ('${W4}', 'bpi_ZZZZZZ', '${sha("z")}')`)).rejects.toThrow(/permission denied/);
  } finally {
    await db.exec("reset role");
  }
});

test("intake rechten: anon leest niets; ingelogde leden lezen geen hash, kunnen intrekken maar niet heractiveren", async () => {
  await db.exec("set role anon");
  try {
    await expect(db.query("select id from contacts")).rejects.toThrow(/permission denied/);
    await expect(db.query("select id from intake_keys")).rejects.toThrow(/permission denied/);
    await expect(db.query(`select public.import_prospects('${W3}', '[]'::jsonb)`)).rejects.toThrow(/permission denied/);
  } finally {
    await db.exec("reset role");
  }
  await asUser(U3, async () => {
    await expect(db.query("select public.intake_prospects($1, '[]'::jsonb)", [TOKEN3])).rejects.toThrow(/permission denied/);
    await expect(db.query("select key_hash from intake_keys")).rejects.toThrow(/permission denied/);
    const visible = await db.query<{ key_prefix: string }>("select key_prefix from intake_keys where revoked_at is null");
    expect(visible.rows).toEqual([{ key_prefix: "bpi_EEEEEE" }]);
    await db.exec("update intake_keys set revoked_at = now() where revoked_at is null");
    await expect(db.exec("update intake_keys set revoked_at = null")).rejects.toThrow(/niet opnieuw/);
  });
  await expect(intake(TOKEN5, [item(99)])).rejects.toThrow(/unauthorized/);
  // Lid van W4 ziet de sleutels van W3 niet
  const other = await asUser(U4, async () => (await db.query<{ workspace_id: string }>("select distinct workspace_id from intake_keys")).rows);
  expect(other).toEqual([{ workspace_id: W4 }]);
});

// ── Pipeline-dashboard ──────────────────────────────────────────────────────

test("pipeline: fases in volgorde, inclusief Prospects en Demo", async () => {
  const r = await db.query<{ v: string }>("select unnest(enum_range(null::deal_stage))::text as v");
  expect(r.rows.map((x) => x.v)).toEqual(["nieuw", "prospect", "benaderd", "gesprek", "demo", "offerte", "gewonnen", "verloren"]);
});

test("pipeline herindeling met oude timestamps: Excel → Prospects, intake blijft Nieuw, ingangsdatum behouden; benadering gemarkeerd", async () => {
  // Aparte database: alle migraties vóór de herindeling, dan historische data, dan de herindeling + trigger.
  const old = new PGlite();
  await old.exec(`
    create schema auth;
    create table auth.users (id uuid primary key);
    create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
    create role authenticated; create role anon; create role service_role bypassrls;
  `);
  const files = migrationFiles();
  const split = files.indexOf("20261212010919_pipeline_prospects.sql");
  for (const f of files.slice(0, split)) await old.exec(readFileSync(`supabase/migrations/${f}`, "utf8"));
  const W = "10000000-0000-0000-0000-000000000601";
  // Historische deals van vóór deze migratie: tijdelijk zonder trigger aangemaakt, zoals in productie.
  await old.exec(`
    insert into workspaces (id, name) values ('${W}', 'Historie');
    insert into contacts (id, workspace_id, name) values
      ('60000000-0000-0000-0000-000000000001', '${W}', 'Excel Prospect'),
      ('60000000-0000-0000-0000-000000000003', '${W}', 'Al Benaderd'),
      ('60000000-0000-0000-0000-000000000004', '${W}', 'Gewonnen Klant');
    insert into contacts (id, workspace_id, name, origin) values ('60000000-0000-0000-0000-000000000002', '${W}', 'Intake Prospect', 'intake');
  `);
  // De backfill uit migratie 1 draait bij lege tabellen; simuleer hem voor deze historische rijen.
  await old.exec(`
    insert into deals (workspace_id, contact_id, stage, created_at, won_at) values
      ('${W}', '60000000-0000-0000-0000-000000000001', 'nieuw', '2026-10-01T12:00:00Z', null),
      ('${W}', '60000000-0000-0000-0000-000000000002', 'nieuw', '2026-12-10T12:00:00Z', null),
      ('${W}', '60000000-0000-0000-0000-000000000003', 'benaderd', '2026-11-01T12:00:00Z', null),
      ('${W}', '60000000-0000-0000-0000-000000000004', 'gewonnen', '2026-09-01T12:00:00Z', '2026-11-20T12:00:00Z');
    update deals set
      stage_changed_at = case when stage = 'gewonnen' and won_at is not null then won_at else created_at end,
      stage_since_estimated = not (stage = 'nieuw' or (stage = 'gewonnen' and won_at is not null));
  `);
  for (const f of files.slice(split)) await old.exec(readFileSync(`supabase/migrations/${f}`, "utf8"));
  const q = async () => (await old.query<{ name: string; stage: string; since: string; est: boolean }>(`
    select c.name, d.stage::text as stage, to_char(d.stage_changed_at at time zone 'UTC', 'YYYY-MM-DD') as since, d.stage_since_estimated as est
    from deals d join contacts c on c.id = d.contact_id order by c.name`)).rows;
  expect(await q()).toEqual([
    { name: "Al Benaderd", stage: "benaderd", since: "2026-11-01", est: true },
    { name: "Excel Prospect", stage: "prospect", since: "2026-10-01", est: false },
    { name: "Gewonnen Klant", stage: "gewonnen", since: "2026-11-20", est: false },
    { name: "Intake Prospect", stage: "nieuw", since: "2026-12-10", est: false },
  ]);
  // Na de herindeling: andere wijzigingen laten de datum staan; een faseovergang zet hem exact op nu.
  await old.exec(`update deals set next_action = 'x'`);
  expect((await q()).map((r) => r.since)).toEqual(["2026-11-01", "2026-10-01", "2026-11-20", "2026-12-10"]);
  await old.exec(`update deals set stage = 'gesprek' where stage = 'benaderd'`);
  const moved = (await q()).find((r) => r.name === "Al Benaderd")!;
  expect(moved.stage).toBe("gesprek");
  expect(moved.est).toBe(false);
  expect(moved.since > "2026-12-01").toBe(true);
  // Nieuw aangemaakt direct in een latere fase = benadering; in Nieuw/Prospects = exact.
  await old.exec(`insert into deals (workspace_id, contact_id, stage) values ('${W}', '60000000-0000-0000-0000-000000000003', 'benaderd'), ('${W}', '60000000-0000-0000-0000-000000000001', 'prospect')`);
  const fresh = (await old.query<{ stage: string; est: boolean }>(`select stage::text as stage, stage_since_estimated as est from deals where created_at > now() - interval '1 minute' order by stage`)).rows;
  expect(fresh).toEqual([{ stage: "benaderd", est: true }, { stage: "prospect", est: false }]);
  await old.close();
});

test("pipeline: betaling aan deal gekoppeld (alleen dezelfde werkruimte), segment alleen geen/heeft, functie niet direct aanroepbaar", async () => {
  const W = "10000000-0000-0000-0000-000000000501", W2X = "10000000-0000-0000-0000-000000000502";
  await db.exec(`
    insert into workspaces (id, name) values ('${W}', 'Pipeline'), ('${W2X}', 'Andere');
    insert into contacts (id, workspace_id, name) values ('50000000-0000-0000-0000-000000000001', '${W}', 'Betaal Salon');
    insert into deals (workspace_id, contact_id, stage) values ('${W}', '50000000-0000-0000-0000-000000000001', 'offerte');
  `);
  const d = (await db.query<{ id: string }>(`select id from deals where workspace_id = '${W}' limit 1`)).rows[0].id;
  await db.exec(`insert into payments (workspace_id, deal_id, amount_cents, currency, type, status, date) values ('${W}', '${d}', 150000, 'SRD', 'aanbetaling', 'ontvangen', '2026-12-11')`);
  expect((await db.query<{ n: number }>(`select count(*)::int as n from payments where deal_id = '${d}'`)).rows[0].n).toBe(1);
  // Zelfde deal vanuit een andere werkruimte koppelen kan niet (samengestelde FK).
  await expect(db.exec(`insert into payments (workspace_id, deal_id, amount_cents, currency, type, status, date) values ('${W2X}', '${d}', 100, 'SRD', 'aanbetaling', 'ontvangen', '2026-12-11')`)).rejects.toThrow(/payments_deal_same_workspace/);
  // Deal verwijderen ontkoppelt de betaling, maar laat werkruimte en bedrag staan.
  await db.exec(`delete from deals where id = '${d}'`);
  expect((await db.query<{ ws: string; deal: string | null }>(`select workspace_id as ws, deal_id as deal from payments where amount_cents = 150000 and workspace_id = '${W}'`)).rows).toEqual([{ ws: W, deal: null }]);
  await expect(db.exec(`update contacts set booking_system = 'misschien' where workspace_id = '${W}'`)).rejects.toThrow(/check/);
  await db.exec(`update contacts set booking_system = 'heeft', booking_system_name = 'eigen app' where workspace_id = '${W}'`);
  const g = await db.query<{ r: string }>(`select r.rolname as r from pg_roles r where has_function_privilege(r.oid, 'public.set_deal_stage_changed_at()', 'execute') and r.rolname in ('anon','authenticated')`);
  expect(g.rows).toEqual([]);
});

// ── Werkbaar voor maandag: contactmoment als één handeling, intake-runs ─────────

const W6 = "10000000-0000-0000-0000-000000000601", W7 = "10000000-0000-0000-0000-000000000602";
const U6 = "00000000-0000-0000-0000-000000000601", U7 = "00000000-0000-0000-0000-000000000602";
const DEAL6 = "61000000-0000-0000-0000-000000000001";
const contactMoment = (user: string, args: { deal?: string; ref: string; stage?: string; action?: string; date?: string; note?: string }) =>
  asUser(user, async () => (await db.query<{ r: { touchpoint: string; herhaald: boolean } }>(
    "select public.log_contact_moment($1, $2, 'whatsapp', 'uit', $3, false, $4::deal_stage, $5, $6::date) as r",
    [args.deal ?? DEAL6, args.ref, args.note ?? "Eerste bericht", args.stage ?? "benaderd", args.action ?? "Reactie opvolgen", args.date ?? TODAY_PLUS(2)])).rows[0].r);
let TODAY6 = "";
const TODAY_PLUS = (n: number) => { const d = new Date(`${TODAY6}T12:00:00Z`); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };

test("contactmoment: contactmoment, fase en bevestigde vervolgactie samen voor de juiste deal; kanaalinstructie blijft", async () => {
  TODAY6 = await today();
  await db.exec(`
    insert into auth.users values ('${U6}'), ('${U7}');
    insert into workspaces (id, name) values ('${W6}', 'Contact 6'), ('${W7}', 'Contact 7');
    insert into workspace_members values ('${W6}', '${U6}'), ('${W7}', '${U7}');
    insert into contacts (id, workspace_id, name) values ('62000000-0000-0000-0000-000000000001', '${W6}', 'Fictieve Salon Zes');
    insert into deals (id, workspace_id, contact_id, stage, next_action, next_action_date, outreach_channel, outreach_note)
      values ('${DEAL6}', '${W6}', '62000000-0000-0000-0000-000000000001', 'nieuw', 'Kanaal en aanpak kiezen', '${TODAY6}', 'whatsapp', 'Vraag naar de zaterdagdrukte');
  `);
  const r = await contactMoment(U6, { ref: "63000000-0000-0000-0000-000000000001" });
  expect(r.herhaald).toBe(false);
  const d = (await db.query<{ stage: string; next_action: string; next_action_date: string; outreach_channel: string; outreach_note: string }>(
    `select stage::text, next_action, next_action_date::text, outreach_channel::text, outreach_note from deals where id = '${DEAL6}'`)).rows[0];
  expect(d).toEqual({ stage: "benaderd", next_action: "Reactie opvolgen", next_action_date: TODAY_PLUS(2), outreach_channel: "whatsapp", outreach_note: "Vraag naar de zaterdagdrukte" });
  const t = (await db.query<{ deal_id: string; workspace_id: string }>(`select deal_id, workspace_id from touchpoints where client_ref = '63000000-0000-0000-0000-000000000001'`)).rows;
  expect(t).toEqual([{ deal_id: DEAL6, workspace_id: W6 }]);
});

test("contactmoment: dubbele klik of retry met dezelfde referentie levert één contactmoment op", async () => {
  const ref = "63000000-0000-0000-0000-000000000002";
  const first = await contactMoment(U6, { ref, stage: "gesprek", action: "Demo inplannen" });
  const again = await contactMoment(U6, { ref, stage: "gesprek", action: "Demo inplannen" });
  // Ook een retry met andere waarden past niets meer aan.
  const third = await contactMoment(U6, { ref, stage: "offerte", action: "Iets anders" });
  expect([first.herhaald, again.herhaald, third.herhaald]).toEqual([false, true, true]);
  expect(again.touchpoint).toBe(first.touchpoint);
  expect(await count("touchpoints", W6, `and client_ref = '${ref}'`)).toBe(1);
  const d = (await db.query<{ stage: string; next_action: string }>(`select stage::text, next_action from deals where id = '${DEAL6}'`)).rows[0];
  expect(d).toEqual({ stage: "gesprek", next_action: "Demo inplannen" });
});

test("contactmoment: vereist een concrete gedateerde vervolgactie, open fase en lidmaatschap; anon mag niets", async () => {
  await expect(contactMoment(U6, { ref: "63000000-0000-0000-0000-000000000003", action: " " })).rejects.toThrow(/invalid_input/);
  await expect(contactMoment(U6, { ref: "63000000-0000-0000-0000-000000000004", date: TODAY_PLUS(-1) })).rejects.toThrow(/invalid_input/);
  await expect(contactMoment(U6, { ref: "63000000-0000-0000-0000-000000000005", stage: "gewonnen" })).rejects.toThrow(/invalid_input/);
  // Lid van een andere werkruimte ziet de deal niet (RLS) en kan niets vastleggen.
  await expect(contactMoment(U7, { ref: "63000000-0000-0000-0000-000000000006" })).rejects.toThrow(/forbidden/);
  expect(await count("touchpoints", W6)).toBe(2);
  expect(await count("touchpoints", W7)).toBe(0);
  await db.exec("set role anon");
  try {
    await expect(db.query(`select public.log_contact_moment('${DEAL6}', gen_random_uuid(), 'whatsapp', 'uit', null, false, 'benaderd', 'Opvolgen', current_date)`)).rejects.toThrow(/permission denied/);
  } finally {
    await db.exec("reset role");
  }
  // Een contactmoment kan niet aan een deal uit een andere werkruimte hangen.
  await expect(db.exec(`insert into touchpoints (workspace_id, contact_id, deal_id, channel, direction) values ('${W7}', '62000000-0000-0000-0000-000000000001', '${DEAL6}', 'mail', 'uit')`)).rejects.toThrow(/touchpoints_deal_same_workspace|foreign key/);
});

const runIntake = async (token: string, items: unknown, report: unknown) => {
  await db.exec("set role service_role");
  try {
    return (await db.query<{ r: Record<string, number | string> }>("select public.intake_prospects($1, $2::jsonb, $3::jsonb) as r",
      [token, JSON.stringify(items), report === null ? null : JSON.stringify(report)])).rows[0].r;
  } finally {
    await db.exec("reset role");
  }
};

test("intake-run: nul nieuwe prospects wordt vastgelegd met verslag; sleutelcontrole zonder verslag legt niets vast", async () => {
  const before = await count("intake_runs", W4);
  // Sleutelcontrole van de ingang: lege lijst zonder verslag = ongeldig, geen run.
  await expect(runIntake(TOKEN4, [], null)).rejects.toThrow(/invalid_batch/);
  expect(await count("intake_runs", W4)).toBe(before);
  const verslag = { focus: { bron: "Instagram", wijk: "Centrum", branche: "Barbershops" }, overgeslagen: 7,
    bronproblemen: [{ bron: "bedrijvengids.example", reden: "niet_bereikbaar" }] };
  const r = await runIntake(TOKEN4, [], verslag);
  expect(r).toMatchObject({ ontvangen: 0, nieuw: 0, dubbel: 0, limiet: 0 });
  // Alleen dubbelen: ook nul nieuw.
  await runIntake(TOKEN4, [item(97)], { overgeslagen: 0 });
  const runs = (await asUser(U4, async () => (await db.query<{ ontvangen: number; nieuw: number; dubbel: number; overgeslagen: number | null; focus_wijk: string | null; bronproblemen: unknown; met_verslag: boolean }>(
    "select ontvangen, nieuw, dubbel, overgeslagen, focus_wijk, bronproblemen, met_verslag from intake_runs order by at, ontvangen")).rows));
  expect(runs.slice(-2)).toEqual([
    { ontvangen: 0, nieuw: 0, dubbel: 0, overgeslagen: 7, focus_wijk: "Centrum", bronproblemen: [{ bron: "bedrijvengids.example", reden: "niet_bereikbaar" }], met_verslag: true },
    { ontvangen: 1, nieuw: 0, dubbel: 1, overgeslagen: 0, focus_wijk: null, bronproblemen: [], met_verslag: true },
  ]);
  // Ongeldig verslag: niets vastgelegd.
  for (const bad of [{ onbekend: 1 }, { bronproblemen: [{ bron: "x.example", reden: "verzonnen" }] }, { focus: { wijk: "a\u0001b" } }, { overgeslagen: -1 }]) {
    await expect(runIntake(TOKEN4, [], bad), JSON.stringify(bad)).rejects.toThrow(/invalid_report/);
  }
  expect(await count("intake_runs", W4)).toBe(before + 2);
});

test("intake-run: leden lezen alleen eigen runs; anon en leden schrijven niet; service_role leest niet", async () => {
  const mine = await asUser(U3, async () => (await db.query<{ workspace_id: string }>("select distinct workspace_id from intake_runs")).rows);
  expect(mine.every((r) => r.workspace_id === W3)).toBe(true);
  await asUser(U4, async () => {
    await expect(db.exec(`insert into intake_runs (workspace_id, dag, ontvangen, nieuw, dubbel, limiet) values ('${W4}', current_date, 0, 0, 0, 0)`)).rejects.toThrow(/permission denied/);
  });
  await db.exec("set role anon");
  try {
    await expect(db.query("select id from intake_runs")).rejects.toThrow(/permission denied/);
  } finally {
    await db.exec("reset role");
  }
  await db.exec("set role service_role");
  try {
    await expect(db.query("select id from intake_runs")).rejects.toThrow(/permission denied/);
  } finally {
    await db.exec("reset role");
  }
});

test("WhatsApp-opvolging claimt één bericht, logt acceptatie en stopt bij reactie of afmelding", async () => {
  const w = "a7770000-0000-0000-0000-000000000001";
  const c = "a7770000-0000-0000-0000-000000000002";
  const d = "a7770000-0000-0000-0000-000000000003";
  const key = "a".repeat(64);
  const phone = "+5977651234";
  await db.exec(`
    reset role;
    insert into workspaces(id,name) values('${w}','Fictieve agentsalon');
    insert into contacts(id,workspace_id,name,phone) values('${c}','${w}','Testsalon','${phone}');
    insert into deals(id,workspace_id,contact_id,stage) values('${d}','${w}','${c}','gesprek');
    insert into outreach_enrollments(workspace_id,contact_id,deal_id,phone,consent,starts_on,enrolled_at)
    values('${w}','${c}','${d}','${phone}','Fictieve WhatsApp-opt-in',current_date-2,now()-interval '1 day');
    insert into private.outreach_keys(workspace_id,secret_hash) values('${w}',sha256(convert_to('${key}','UTF8')));
    set role anon;
  `);
  const claim = () => db.query<{ id: string; segment: string }>("select * from outreach_claim($1,$2,true,true)",[w,key]);
  try {
    await expect(db.query("select * from outreach_claim($1,$2,true,true)",[w,"b".repeat(64)])).rejects.toThrow(/Ongeldige agentsleutel/);
    expect((await claim()).rows).toEqual([]);
    await db.exec(`reset role; insert into outreach_agent_settings values('${w}',true); set role anon;`);
    const [entry] = (await claim()).rows;
    expect(entry.segment).toBe("warm");
    expect((await claim()).rows).toEqual([]);
    const recipient = await db.query("select * from outreach_recipient($1,$2,$3)",[w,key,entry.id]);
    expect(recipient.rows).toEqual([{ phone, company: "Testsalon" }]);
    await db.query("select outreach_finish($1,$2,$3,'accepted','test-meta-id')",[w,key,entry.id]);
    await db.query("select outreach_webhook($1,$2,'test-meta-id','delivered',null,now(),false)",[w,key]);
    await db.query("select outreach_webhook($1,$2,'test-incoming','incoming',$3,now(),true)",[w,key,phone]);
    await db.query("select outreach_webhook($1,$2,'test-incoming','incoming',$3,now(),true)",[w,key,phone]);
    expect((await claim()).rows).toEqual([]);
  } finally {
    await db.exec("reset role;");
  }
  expect((await db.query("select direction::text from touchpoints where workspace_id=$1 order by direction",[w])).rows).toEqual([{direction:"in"},{direction:"uit"}]);
  expect((await db.query("select status from outreach_deliveries where workspace_id=$1",[w])).rows).toEqual([{status:"delivered"}]);
  expect((await db.query("select phone from outreach_optouts where workspace_id=$1",[w])).rows).toEqual([{phone}]);
});

test("boekingssysteempitches gaan voor en delen de daglimiet met opvolging", async () => {
  const w = "b7770000-0000-0000-0000-000000000001";
  const key = "c".repeat(64);
  await db.exec(`
    reset role;
    insert into workspaces(id,name) values('${w}','Fictieve boekingssysteempitches');
    insert into private.outreach_keys(workspace_id,secret_hash) values('${w}',sha256(convert_to('${key}','UTF8')));
    insert into outreach_agent_settings values('${w}',true);
    with n as (select g, gen_random_uuid() as contact from generate_series(1,13) g),
    c as (insert into contacts(id,workspace_id,name,phone,booking_system,pitch,source_url)
      select contact,'${w}','Fictieve prospect '||g,'+5977651'||lpad(g::text,3,'0'),case when g=13 then 'heeft' end,
        'Gecontroleerd aanhaakpunt','https://salon.example/'
      from n returning id,name,phone),
    d as (insert into deals(workspace_id,contact_id,stage,service)
      select '${w}',id,case when name like '% 12' then 'demo'::deal_stage else 'nieuw'::deal_stage end,'booking' from c returning id,contact_id)
    insert into outreach_enrollments(workspace_id,contact_id,deal_id,phone,consent,starts_on,consent_on,purpose)
    select '${w}',c.id,d.id,c.phone,'Fictieve toestemming',current_date - 1,case when c.name not like '% 11' then current_date - 1 end,case when c.name like '% 12' then 'followup' else 'booking_pitch' end
    from c join d on d.contact_id=c.id;
    set role anon;
  `);
  const claim = () => db.query<{id:string;purpose:string}>("select * from outreach_claim_bookings($1,$2,true,true,true)",[w,key]);
  try {
    const batch = (await claim()).rows;
    expect(batch).toHaveLength(10);
    expect(batch.every((m) => m.purpose==="booking_pitch")).toBe(true);
    expect((await claim()).rows).toHaveLength(0);
    const [message] = batch;
    const target = await db.query<{ phone: string; company: string }>("select * from outreach_pitch_recipient($1,$2,$3)",[w,key,message.id]);
    expect(target.rows).toHaveLength(1);
    expect(target.rows[0].company).not.toBe("Fictieve prospect 13");
    expect(target.rows[0].company).not.toBe("Fictieve prospect 11");
    await db.query("select outreach_finish($1,$2,$3,'accepted','fictief-pitch')",[w,key,message.id]);
    await db.query("select outreach_finish($1,$2,$3,'accepted','fictief-pitch')",[w,key,message.id]);
    expect((await db.query("select * from outreach_pitch_recipient($1,$2,$3)",[w,key,message.id])).rows).toEqual([]);
    await db.query("select outreach_webhook($1,$2,'fake-pitch-stop','incoming',$3,now(),true)",[w,key,target.rows[0].phone]);
  } finally {
    await db.exec("reset role;");
  }
  expect((await db.query("select distinct pitch_variant from outreach_deliveries where workspace_id=$1", [w])).rows).toEqual([{ pitch_variant: "Standaard" }]);
  expect((await db.query("select d.contact_id from outreach_deliveries d join contacts c on c.id=d.contact_id where d.workspace_id=$1 and c.name like '% 11'", [w])).rows).toEqual([]);
  expect((await db.query("select stage::text from deals where workspace_id=$1 and stage='benaderd'",[w])).rows).toEqual([{stage:"benaderd"}]);
  expect((await db.query("select count(*)::int as n from touchpoints where workspace_id=$1 and direction='uit'",[w])).rows).toEqual([{n:1}]);
});

test("template-batch met projectbinding: RLS, samengestelde FK en conflict negeren", async () => {
  const u = "00000000-0000-0000-0000-000000000121";
  const w = "10000000-0000-0000-0000-000000000121";
  const foreign = "10000000-0000-0000-0000-000000000122";
  const p = "20000000-0000-0000-0000-000000000121";
  const f = "20000000-0000-0000-0000-000000000122";
  await db.exec(`
    insert into auth.users values ('${u}');
    insert into workspaces (id,name) values ('${w}','Template'), ('${foreign}','Ander');
    insert into workspace_members values ('${w}','${u}');
    insert into projects (id,workspace_id,name) values ('${p}','${w}','Voorbeeld'), ('${f}','${foreign}','Ander');
    set role authenticated; select set_config('request.jwt.claim.sub','${u}',false);
  `);
  const sql = "insert into tasks(workspace_id,project_id,title,workstream,import_key) values($1,$2,$3,'platform',$4) on conflict(workspace_id,import_key) do nothing returning id";
  try {
    expect((await db.query(sql,[w,p,"Kwaliteit",`tpl/${p}/quality`])).rows).toHaveLength(1);
    await db.query("update tasks set status='afgerond' where import_key=$1",[`tpl/${p}/quality`]);
    expect((await db.query(sql,[w,p,"Nieuwe titel",`tpl/${p}/quality`])).rows).toHaveLength(0);
    expect((await db.query("select title,status::text from tasks where project_id=$1",[p])).rows).toEqual([{title:"Kwaliteit",status:"afgerond"}]);
    await expect(db.query(sql,[w,f,"Fout",`tpl/${f}/quality`])).rejects.toThrow(/foreign key/);
    await expect(db.query(sql,[foreign,f,"Fout",`tpl/${f}/quality`])).rejects.toThrow(/row-level security/);
    expect((await db.query("select id from tasks where project_id=$1",[f])).rows).toHaveLength(0);
  } finally { await db.exec("reset role"); }
});


test("AI-opdrachten bewaren de projectfase, laten maar één actieve run toe en vereisen eigen werkruimte en beoordeling", async () => {
  const a = crypto.randomUUID(), b = crypto.randomUUID();
  const ws1 = crypto.randomUUID(), ws2 = crypto.randomUUID();
  const project = crypto.randomUUID(), task = crypto.randomUUID(), run = crypto.randomUUID();
  await db.query("insert into auth.users values ($1), ($2)", [a, b]);
  await db.query("insert into workspaces(id, name) values ($1, 'Voorbeeld A'), ($2, 'Voorbeeld B')", [ws1, ws2]);
  await db.query("insert into workspace_members values ($1, $2), ($3, $4)", [ws1, a, ws2, b]);
  await db.query("insert into projects(id, workspace_id, name, stage) values ($1, $2, 'Voorbeeldproject', 'bouw')", [project, ws1]);
  await db.query("insert into tasks(id, workspace_id, project_id, title, workstream) values ($1, $2, $3, 'Testplan', 'klantwerk')", [task, ws1, project]);
  const start = (user: string, id: string) => db.query(
    "select r.id, r.phase::text from start_project_ai_run($1,$2,$3,$4,'claude','Maak een testplan voor deze fictieve site.') r",
    [ws1, user, task, id],
  );
  await db.exec("set role service_role");
  try {
    await expect(start(b, run)).rejects.toThrow("Geen toegang");
    expect((await start(a, run)).rows).toEqual([{ id: run, phase: "bouw" }]);
    expect((await start(a, crypto.randomUUID())).rows).toEqual([{ id: null, phase: null }]);
    const finish = await db.query("select finish_project_ai_run($1,$2,$3,'Resultaat uit test',null) as saved", [ws1, task, run]);
    expect(finish.rows).toEqual([{ saved: true }]);
  } finally { await db.exec("reset role"); }

  await asUser(b, async () => {
    expect((await db.query("select id from project_ai_runs where id = $1", [run])).rows).toEqual([]);
    await expect(db.query("select review_project_ai_run($1,$2,$3,true)", [ws1, task, run])).rejects.toThrow("Geen toegang");
  });
  await asUser(a, async () => {
    await expect(db.query("select finish_project_ai_run($1,$2,$3,'Vervalst',null)", [ws1, task, run])).rejects.toThrow(/permission denied/);
    expect((await db.query("select status from tasks where id = $1", [task])).rows).toEqual([{ status: "te_doen" }]);
    expect((await db.query("select review_project_ai_run($1,$2,$3,true) as saved", [ws1, task, run])).rows).toEqual([{ saved: true }]);
    expect((await db.query("select review_project_ai_run($1,$2,$3,true) as saved", [ws1, task, run])).rows).toEqual([{ saved: false }]);
    expect((await db.query("select status from tasks where id = $1", [task])).rows).toEqual([{ status: "afgerond" }]);
    expect((await db.query("select status, reviewed_by from project_ai_runs where id = $1", [run])).rows)
      .toEqual([{ status: "approved", reviewed_by: a }]);
  });
});
