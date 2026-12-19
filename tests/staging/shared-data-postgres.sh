#!/usr/bin/env bash
# Synthetic PostgreSQL container only. No DATABASE_URL, external host or service key.
set -euo pipefail
[[ "${GITHUB_ACTIONS:-}" == true && "${CI:-}" == true ]] || { echo "Disposable GitHub CI service required"; exit 1; }
: "${PG_CONTAINER:?CI PostgreSQL service container required}"
[[ "$PG_CONTAINER" =~ ^[a-f0-9]{64}$ ]] || { echo "Expected disposable container id"; exit 1; }
[[ "$(docker inspect --format '{{.Config.Image}}' "$PG_CONTAINER")" == "postgres:17@sha256:6525076e7f52379c00944325cbe0c01d649cc01a505e24d9873b2a5199cadb30" ]] || { echo "Unexpected test image"; exit 1; }
cd "$(dirname "$0")/../.."
tmp="$(mktemp -d)"
trap 'rm -rf "$tmp"' EXIT
db() { docker exec -i "$PG_CONTAINER" psql -X -v ON_ERROR_STOP=1 -U postgres -d "$1" "${@:2}"; }
db postgres <<'SQL'
create database pilot_test;
create database pilot_restore;
create role anon nologin;
create role authenticated nologin;
create role service_role nologin bypassrls;
SQL
db pilot_test <<'SQL'
create schema auth;
create table auth.users(id uuid primary key);
SQL
db pilot_test < supabase/pilot/0001_shared_data.sql
db pilot_test <<'SQL'
insert into auth.users values ('20000000-0000-0000-0000-000000000001'),('20000000-0000-0000-0000-000000000002');
insert into platform_pilot.businesses values
 ('10000000-0000-0000-0000-000000000001','Synthetic A'),('10000000-0000-0000-0000-000000000002','Synthetic B');
insert into platform_pilot.memberships values
 ('10000000-0000-0000-0000-000000000001','20000000-0000-0000-0000-000000000001','owner',true),
 ('10000000-0000-0000-0000-000000000002','20000000-0000-0000-0000-000000000002','owner',true);
insert into platform_pilot.aggregates(business_id,domain,state)
select id,domain,jsonb_build_object('businessId',id::text,'syntheticCounter',0)
from platform_pilot.businesses cross join unnest(array['booking','webshop','quotation']) domain;
SQL

for domain in booking webshop quotation; do
  # Connection A holds the same aggregate lock as the adapter. B must block and
  # re-evaluate the version predicate after A commits. Each event is atomic.
  cat > "$tmp/winner.sql" <<SQL
begin;
set local statement_timeout='20s';
set local role platform_pilot_writer;
select set_config('platform_pilot.actor_id','20000000-0000-0000-0000-000000000001',true),
       set_config('platform_pilot.business_id','10000000-0000-0000-0000-000000000001',true);
select version from platform_pilot.aggregates where domain='$domain' for update;
select pg_sleep(5);
with changed as (
 update platform_pilot.aggregates set version=version+1,state=jsonb_set(state,'{syntheticCounter}','1') where domain='$domain' and version=0 returning business_id,version
)
insert into platform_pilot.events(business_id,domain,version,actor_id,action)
select business_id,'$domain',version,'20000000-0000-0000-0000-000000000001','$domain.create' from changed;
commit;
SQL
  cat > "$tmp/loser.sql" <<SQL
begin;
set local statement_timeout='20s';
set local role platform_pilot_writer;
select set_config('platform_pilot.actor_id','20000000-0000-0000-0000-000000000001',true),
       set_config('platform_pilot.business_id','10000000-0000-0000-0000-000000000001',true);
select version from platform_pilot.aggregates where domain='$domain' for update;
with changed as (
 update platform_pilot.aggregates set version=version+1,state=jsonb_set(state,'{syntheticCounter}','2') where domain='$domain' and version=0 returning business_id,version
)
insert into platform_pilot.events(business_id,domain,version,actor_id,action)
select business_id,'$domain',version,'20000000-0000-0000-0000-000000000001','$domain.create' from changed;
commit;
SQL
  db pilot_test < "$tmp/winner.sql" > "$tmp/winner.log" & first=$!
  # Confirm first transaction has acquired its lock and is sleeping.
  locked=0
  for _ in {1..30}; do
    if [[ "$(db pilot_test -Atc "select count(*) from pg_stat_activity where datname='pilot_test' and wait_event='PgSleep'")" == 1 ]]; then locked=1; break; fi
    sleep 0.1
  done
  [[ "$locked" == 1 ]]
  db pilot_test < "$tmp/loser.sql" > "$tmp/loser.log" & second=$!
  blocked=0
  for _ in {1..30}; do
    if [[ "$(db pilot_test -Atc "select count(*) from pg_stat_activity where datname='pilot_test' and wait_event_type='Lock' and query like 'select version from platform_pilot.aggregates%'")" == 1 ]]; then blocked=1; break; fi
    sleep 0.1
  done
  wait "$first"; wait "$second"
  [[ "$blocked" == 1 ]]
  grep -q 'INSERT 0 1' "$tmp/winner.log"
  grep -q 'INSERT 0 0' "$tmp/loser.log"
  echo "PASS: independent sessions, lock and CAS — $domain"
done

# Validate tenant separation and immutable audit privileges on the writer role.
db pilot_test <<'SQL'
do $$
begin
 if (select count(*) from platform_pilot.aggregates where version=1 and state->>'syntheticCounter'='1') <> 3 then raise exception 'Incorrect winner states'; end if;
 if (select count(*) from platform_pilot.aggregates where version=0 and state->>'syntheticCounter'='0') <> 3 then raise exception 'Other tenant changed'; end if;
 if (select count(*) from platform_pilot.events) <> 3 then raise exception 'Incorrect audit total'; end if;
 if has_table_privilege('platform_pilot_writer','platform_pilot.events','UPDATE,DELETE') then raise exception 'Writer audit mutation grants'; end if;
end $$;
begin;
set local role platform_pilot_writer;
select set_config('platform_pilot.actor_id','20000000-0000-0000-0000-000000000001',true),
       set_config('platform_pilot.business_id','10000000-0000-0000-0000-000000000002',true);
do $$ begin if exists(select 1 from platform_pilot.aggregates) then raise exception 'Forged tenant visible'; end if; end $$;
rollback;
SQL
for role in anon authenticated service_role; do
  if db pilot_test -c "set role $role; select * from platform_pilot.aggregates" > "$tmp/denial.log" 2>&1; then
    echo "FAIL: $role could read pilot"; exit 1
  fi
  grep -qi 'permission denied' "$tmp/denial.log"
done
echo "PASS: tenant and direct API role isolation"
# A fresh database in the same ephemeral cluster; cluster roles intentionally preexist.
docker exec "$PG_CONTAINER" pg_dump -U postgres -Fc pilot_test > "$tmp/pilot.dump"
test -s "$tmp/pilot.dump"
docker exec -i "$PG_CONTAINER" pg_restore -U postgres -d pilot_restore --exit-on-error < "$tmp/pilot.dump"
snapshot() { db "$1" -Atc "select jsonb_build_object('businesses',(select jsonb_agg(to_jsonb(b) order by id) from platform_pilot.businesses b),'memberships',(select jsonb_agg(to_jsonb(m) order by business_id,user_id) from platform_pilot.memberships m),'aggregates',(select jsonb_agg(to_jsonb(a) order by business_id,domain) from platform_pilot.aggregates a),'events',(select jsonb_agg(to_jsonb(e) order by business_id,domain,version) from platform_pilot.events e))"; }
[[ "$(snapshot pilot_test)" == "$(snapshot pilot_restore)" ]]
[[ "$(db pilot_restore -Atc "select count(*) from pg_class where relnamespace='platform_pilot'::regnamespace and relkind='r' and relrowsecurity")" == 4 ]]
[[ "$(db pilot_restore -Atc "select count(*) from pg_policies where schemaname='platform_pilot'")" == 4 ]]
for role in anon authenticated service_role; do
  if db pilot_restore -c "set role $role; select * from platform_pilot.aggregates" > "$tmp/restore-denial.log" 2>&1; then echo "FAIL: restored $role access"; exit 1; fi
  grep -qi 'permission denied' "$tmp/restore-denial.log"
done
db pilot_restore <<'SQL'
begin;
set local role platform_pilot_writer;
select set_config('platform_pilot.actor_id','20000000-0000-0000-0000-000000000001',true),
       set_config('platform_pilot.business_id','10000000-0000-0000-0000-000000000002',true);
do $$ begin if exists(select 1 from platform_pilot.aggregates) then raise exception 'Restored forged tenant visible'; end if; end $$;
rollback;
SQL
echo "PASS: synthetic logical dump, fresh database restore, state/audit/RLS policy and access verification"
