import { PGlite } from "@electric-sql/pglite";
import { readFileSync, readdirSync } from "node:fs";
import { beforeAll, expect, test } from "vitest";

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
  // Zoals geregistreerd op live Supabase (list_migrations).
  expect(files).toEqual([
    "20261211173019_init.sql",
    "20261211173029_tasks.sql",
    "20261211174705_rpc_grants.sql",
  ]);
});
