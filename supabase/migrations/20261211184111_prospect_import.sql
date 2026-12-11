-- Prospect-import: ontdubbelen op genormaliseerd nummer en bron-ID, bronvelden, won_at en een atomaire import-RPC.

-- 1. Nummernormalisatie (identiek aan src/lib/phone.ts; tests bewaken de gelijkheid).
create function public.normalize_phone(raw text) returns text
language plpgsql immutable set search_path = '' as $$
declare
  s text;
  d text;
  intl boolean;
begin
  if raw is null then return null; end if;
  s := btrim(regexp_replace(raw, '[\t\n\r\f\v    ]+', ' ', 'g'));
  if s = '' or s ~ '[^0-9 +()./-]' then return null; end if;
  d := regexp_replace(s, '[^0-9]', '', 'g');
  intl := left(s, 1) = '+';
  if not intl and left(d, 2) = '00' then intl := true; d := substr(d, 3); end if;
  if left(d, 3) = '597' and substr(d, 4) ~ '^[2-9][0-9]{5,6}$' then return '+597' || substr(d, 4); end if;
  if intl then
    if d ~ '^[1-9][0-9]{7,14}$' and left(d, 3) <> '597' then return '+' || d; end if;
    return null;
  end if;
  if d ~ '^[2-9][0-9]{5,6}$' then return '+597' || d; end if;
  if left(d, 1) = '0' and substr(d, 2) ~ '^[2-9][0-9]{5,6}$' then return '+597' || substr(d, 2); end if;
  return null;
end;
$$;

-- 2. Bronvelden op contacten.
alter table contacts
  add column phone_e164 text,
  add column source_id text check (char_length(btrim(source_id)) between 1 and 40),
  add column priority text check (priority in ('A','B','C','D','X')),
  add column pitch text check (char_length(pitch) <= 500),
  add column source_status text check (char_length(source_status) <= 40),
  add column source_phase text check (char_length(source_phase) <= 80),
  add column source_note text check (char_length(source_note) <= 1000),
  add column location text check (char_length(location) <= 200);

-- Bestaande contacten: oudste per nummer krijgt het genormaliseerde nummer; eventuele dubbelen blijven leeg.
with n as (
  select id, public.normalize_phone(phone) as p,
         row_number() over (partition by workspace_id, public.normalize_phone(phone) order by created_at, id) as rn
  from contacts
)
update contacts c set phone_e164 = n.p from n where c.id = n.id and n.p is not null and n.rn = 1;

create unique index contacts_workspace_phone_key on contacts (workspace_id, phone_e164) where phone_e164 is not null;
create unique index contacts_workspace_source_id_key on contacts (workspace_id, upper(source_id)) where source_id is not null;

-- phone_e164 wordt altijd door de database afgeleid van phone (niet door de client gezet).
create function public.set_contact_phone_e164() returns trigger
language plpgsql set search_path = '' as $$
begin
  if tg_op = 'INSERT' or new.phone is distinct from old.phone then
    new.phone_e164 := public.normalize_phone(new.phone);
  else
    new.phone_e164 := old.phone_e164;
  end if;
  return new;
end;
$$;
create trigger contacts_phone_e164 before insert or update on contacts
  for each row execute function public.set_contact_phone_e164();

-- 3. Moment van winnen, voor "vandaag gewonnen".
alter table deals add column won_at timestamptz;

create function public.set_deal_won_at() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.stage <> 'gewonnen' then
    new.won_at := null;
  elsif tg_op = 'INSERT' then
    new.won_at := coalesce(new.won_at, now());
  elsif old.stage <> 'gewonnen' then
    new.won_at := now();
  else
    new.won_at := coalesce(old.won_at, new.won_at);
  end if;
  return new;
end;
$$;
create trigger deals_won_at before insert or update on deals
  for each row execute function public.set_deal_won_at();

-- 4. Atomaire, herhaalbare import per werkruimte. Security invoker: RLS blijft gelden.
create function public.import_prospects(p_workspace uuid, p_rows jsonb) returns jsonb
language plpgsql security invoker set search_path = '' as $$
declare
  r jsonb;
  v_phone text;
  v_sid text;
  v_contact public.contacts;
  v_new uuid;
  v_inserted int := 0;
  v_existing int := 0;
begin
  if p_workspace is null or not public.is_member(p_workspace) then
    raise exception 'Geen toegang tot deze werkruimte' using errcode = '42501';
  end if;
  if jsonb_typeof(p_rows) is distinct from 'array' or jsonb_array_length(p_rows) > 1000 then
    raise exception 'Gebruik 0 tot 1000 importrijen' using errcode = '22023';
  end if;
  -- Twee gelijktijdige imports in dezelfde werkruimte wachten op elkaar.
  perform pg_advisory_xact_lock(hashtextextended('import_prospects:' || p_workspace::text, 0));

  for r in select value from jsonb_array_elements(p_rows) loop
    v_phone := public.normalize_phone(r->>'phone');
    if v_phone is null or v_phone is distinct from r->>'phone_e164' or nullif(btrim(r->>'name'), '') is null then
      raise exception 'Ongeldige importrij %', coalesce(r->>'source_id', r->>'name', '?') using errcode = '22023';
    end if;
    v_sid := nullif(btrim(r->>'source_id'), '');

    select * into v_contact from public.contacts c where c.workspace_id = p_workspace and c.phone_e164 = v_phone;
    if not found and v_sid is not null then
      select * into v_contact from public.contacts c where c.workspace_id = p_workspace and upper(c.source_id) = upper(v_sid);
    end if;

    if found then
      -- Bestaand: niets overschrijven, alleen lege bronvelden aanvullen. Fase en opvolging blijven zoals in Cockpit.
      v_existing := v_existing + 1;
      update public.contacts c set
        industry = coalesce(c.industry, r->>'industry'),
        location = coalesce(c.location, r->>'location'),
        priority = coalesce(c.priority, r->>'priority'),
        pitch = coalesce(c.pitch, r->>'pitch'),
        source_status = coalesce(c.source_status, r->>'source_status'),
        source_phase = coalesce(c.source_phase, r->>'source_phase'),
        source_note = coalesce(c.source_note, r->>'source_note'),
        source_id = case
          when c.source_id is null and v_sid is not null and not exists (
            select 1 from public.contacts o where o.workspace_id = p_workspace and upper(o.source_id) = upper(v_sid)
          ) then v_sid
          else c.source_id end
      where c.id = v_contact.id;
    else
      insert into public.contacts (workspace_id, name, phone, source_channel, source_id, industry, location, priority,
                                   pitch, source_status, source_phase, source_note)
      values (p_workspace, btrim(r->>'name'), r->>'phone', 'whatsapp', v_sid, r->>'industry', r->>'location', r->>'priority',
              r->>'pitch', r->>'source_status', r->>'source_phase', r->>'source_note')
      returning id into v_new;
      insert into public.deals (workspace_id, contact_id, stage, service, next_action, next_action_date)
      values (p_workspace, v_new, (r->>'stage')::public.deal_stage, nullif(r->>'service', '')::public.service_type,
              r->>'next_action', nullif(r->>'next_action_date', '')::date);
      v_inserted := v_inserted + 1;
    end if;
  end loop;

  return jsonb_build_object('inserted', v_inserted, 'existing', v_existing);
end;
$$;

-- 5. Rechten: alleen ingelogde gebruikers (Supabase-advies 0028).
revoke execute on function public.normalize_phone(text) from public, anon;
revoke execute on function public.set_contact_phone_e164() from public, anon;
revoke execute on function public.set_deal_won_at() from public, anon;
revoke execute on function public.import_prospects(uuid, jsonb) from public, anon;
grant execute on function public.normalize_phone(text) to authenticated;
grant execute on function public.import_prospects(uuid, jsonb) to authenticated;
