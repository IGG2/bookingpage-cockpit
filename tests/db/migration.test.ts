import { PGlite } from "@electric-sql/pglite";
import { readFileSync, readdirSync } from "node:fs";
import { beforeAll, expect, test } from "vitest";
import { PHONE_CASES } from "@/lib/phone";

const TABLES = [
  "workspaces", "workspace_members", "contacts", "deals", "touchpoints", "projects",
  "payments", "subscriptions", "fx_rates", "goals", "routine_checks", "notes",
  "tasks",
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
  // De eerste drie zoals geregistreerd op live Supabase (list_migrations); nieuwe migraties komen daarna.
  expect(files.slice(0, 3)).toEqual([
    "20261211173019_init.sql",
    "20261211173029_tasks.sql",
    "20261211174705_rpc_grants.sql",
  ]);
  expect(files.slice(3)).toEqual(["20261212090000_prospect_import.sql"]);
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
