#!/usr/bin/env bash
# Controleert op een echte (wegwerp)Postgres dat gelijktijdige intrekking/rotatie een lopende intake als 401 laat eindigen.
# PGlite (tests/db) heeft maar één verbinding, daarom dit aparte script. Intake draait als service_role (zoals de Edge Function). Alleen fictieve sleutels; nooit tegen productie.
# Gebruik: PGHOST=… PGPORT=… PGUSER=postgres scripts/intake-concurrency-check.sh
set -euo pipefail
cd "$(dirname "$0")/.."
DB=intake_cc_$$
psql -qX -d postgres -c "create database $DB" >/dev/null
trap 'psql -qX -d postgres -c "drop database if exists $DB" >/dev/null' EXIT
P() { psql -qtAX -v ON_ERROR_STOP=1 -d "$DB" "$@"; }

P <<'SQL' >/dev/null
create schema auth;
create table auth.users (id uuid primary key);
create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
do $$ begin create role authenticated; exception when duplicate_object then null; end $$;
do $$ begin create role anon; exception when duplicate_object then null; end $$;
do $$ begin create role service_role bypassrls; exception when duplicate_object then null; end $$;
grant usage on schema auth to authenticated, anon;
SQL
for f in $(ls supabase/migrations/*.sql | sort); do P -f "$f" >/dev/null; done

U=00000000-0000-0000-0000-0000000000c1; W=10000000-0000-0000-0000-0000000000c1
T1="bpi_$(printf 'H%.0s' {1..43})"; T2="bpi_$(printf 'J%.0s' {1..43})"; T3="bpi_$(printf 'K%.0s' {1..43})"
sha() { printf '%s' "$1" | sha256sum | cut -d' ' -f1; }
P -c "insert into auth.users values ('$U'); insert into workspaces (id, name) values ('$W', 'CC');
      insert into workspace_members values ('$W', '$U');
      insert into intake_keys (workspace_id, key_prefix, key_hash) values ('$W', 'bpi_HHHHHH', '$(sha "$T1")');" >/dev/null
TODAY=$(P -c "select (now() at time zone 'America/Paramaribo')::date")
ITEM() { echo "[{\"company\":\"Gelijktijdig $1\",\"location\":\"Paramaribo\",\"service_fit\":\"booking\",\"fit_reason\":\"Fictieve test voor gelijktijdigheid.\",\"source_url\":\"https://voorbeeld.example/$1\",\"source_checked_on\":\"$TODAY\",\"contact\":{\"email\":\"t$1@voorbeeld.example\"}}]"; }
intake() { P -c "set role service_role; select public.intake_prospects('$1', '$(ITEM "$2")'::jsonb)" 2>&1 || true; }

fail=0
check() { if grep -q "$2" <<<"$3"; then echo "OK   $1"; else echo "FOUT $1: $3"; fail=1; fi; }

# 1. Intrekking loopt (nog niet vastgelegd) terwijl de intake start → intake wacht op de row-lock en eindigt als 401.
P -c "begin; update intake_keys set revoked_at = now() where revoked_at is null; select pg_sleep(2); commit;" >/dev/null &
sleep 0.5; out=$(intake "$T1" 1); wait
check "gelijktijdige intrekking → 401" "unauthorized" "$out"

# 2. Rotatie loopt terwijl de intake start met de oude sleutel → 401; daarna werkt de nieuwe sleutel.
P -c "insert into intake_keys (workspace_id, key_prefix, key_hash) values ('$W', 'bpi_JJJJJJ', '$(sha "$T2")');" >/dev/null
P -c "begin; set local role authenticated; select set_config('request.jwt.claim.sub', '$U', true);
      select public.rotate_intake_key('$W', 'bpi_KKKKKK', '$(sha "$T3")'); select pg_sleep(2); commit;" >/dev/null &
sleep 0.5; out=$(intake "$T2" 2); wait
check "gelijktijdige rotatie: oude sleutel → 401" "unauthorized" "$out"
check "na rotatie: nieuwe sleutel werkt" '"nieuw": 1' "$(intake "$T3" 3)"
check "precies één actieve sleutel" "^1$" "$(P -c "select count(*) from intake_keys where revoked_at is null")"

# 3. Mislukte rotatie (ongeldige hash) laat de werkende sleutel actief.
out=$(P -c "set role authenticated; select set_config('request.jwt.claim.sub', '$U', false); select public.rotate_intake_key('$W', 'bpi_LLLLLL', 'geen-hash')" 2>&1 || true)
check "mislukte rotatie geeft fout" "check" "$out"
check "werkende sleutel blijft werken" '"nieuw": 1' "$(intake "$T3" 4)"

# 4. Tien gelijktijdige intakes van één item op een lege dag: precies tien nieuw, geen extra.
for i in $(seq 10 21); do (intake "$T3" "$i" >/dev/null) & done; wait
check "daglimiet bij gelijktijdigheid (max. 10)" "^10$" "$(P -c "select count(*) from contacts where workspace_id = '$W' and origin = 'intake'")"
exit $fail
