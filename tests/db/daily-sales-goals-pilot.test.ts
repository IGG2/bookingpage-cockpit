import { PGlite } from "@electric-sql/pglite";
import { afterAll,beforeAll,expect,test } from "vitest";
import { readFileSync,readdirSync } from "node:fs";
const a="10000000-0000-0000-0000-000000000001",b="10000000-0000-0000-0000-000000000002";
const actor="20000000-0000-0000-0000-000000000001",other="20000000-0000-0000-0000-000000000002";
const db=new PGlite();
beforeAll(async()=>{
  await db.exec("create schema auth; create table auth.users(id uuid primary key); create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$; create role authenticated; create role anon; create role service_role bypassrls;");
  for(const file of readdirSync("supabase/migrations").filter(f=>f.endsWith(".sql")).sort()) await db.exec(readFileSync("supabase/migrations/"+file,"utf8"));
  await db.exec(readFileSync("supabase/pilot/daily-sales-goals.sql","utf8"));
  await db.exec(`insert into auth.users values ('${actor}'),('${other}'); insert into workspaces(id,name) values ('${a}','Synthetic A'),('${b}','Synthetic B'); insert into workspace_members values ('${a}','${actor}'),('${b}','${other}'); insert into daily_sales_goals(workspace_id) values ('${a}'),('${b}');`);
},30000);
afterAll(async()=>db.close());
test("member can save its own goals and cannot see or change other workspaces",async()=>{
  await db.exec(`set role authenticated; select set_config('request.jwt.claim.sub','${actor}',false);`);
  try {
    expect((await db.query("select workspace_id from daily_sales_goals")).rows).toEqual([{workspace_id:a}]);
    await db.exec(`insert into daily_sales_goals(workspace_id,pitch_min,pitch_max,followups,warm_leads) values ('${a}',3,8,9,4) on conflict(workspace_id) do update set workspace_id=excluded.workspace_id,pitch_min=excluded.pitch_min,pitch_max=excluded.pitch_max,followups=excluded.followups,warm_leads=excluded.warm_leads`);
    expect((await db.query("select pitch_min,followups from daily_sales_goals")).rows).toEqual([{pitch_min:3,followups:9}]);
    expect((await db.query("update daily_sales_goals set followups=99 where workspace_id=$1 returning workspace_id",[b])).rows).toEqual([]);
    await expect(db.exec(`insert into daily_sales_goals(workspace_id) values ('${b}') on conflict(workspace_id) do update set followups=99`)).rejects.toThrow(/row-level|policy/);
    await expect(db.exec("update daily_sales_goals set pitch_min=10,pitch_max=2")).rejects.toThrow(/check constraint/);
    await expect(db.exec("delete from daily_sales_goals")).rejects.toThrow(/permission denied/);
  } finally {await db.exec("reset role");}
  expect((await db.query("select followups from daily_sales_goals where workspace_id=$1",[b])).rows).toEqual([{followups:5}]);
});
test("anonymous and API service roles cannot read goals",async()=>{
  for(const role of ["anon","service_role"]){
    await db.exec("set role "+role);
    try{await expect(db.query("select * from daily_sales_goals")).rejects.toThrow(/permission denied/);}
    finally{await db.exec("reset role");}
  }
});
