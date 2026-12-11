-- Prospect-intake voor de geplande Claude-taak: één intrekbare sleutel per werkruimte, alleen toevoegen.
-- De werkruimte volgt uitsluitend uit de sleutel; de aanvrager kan niets lezen en krijgt alleen tellingen terug.

-- 1. Bron, contactkanalen en herkomst op contacten; kanaalkeuze en instructie op deals.
alter table contacts
  add column website text check (char_length(website) <= 300 and website ~* '^https?://[^[:space:]]+$'),
  add column whatsapp_ok boolean,
  add column source_url text check (char_length(source_url) <= 2000 and source_url ~* '^https?://[^[:space:]]+$'),
  add column source_checked_on date,
  add column origin text check (origin in ('intake'));

create index contacts_intake_day_idx on contacts (workspace_id, created_at) where origin = 'intake';

alter table deals
  add column outreach_channel channel,
  add column outreach_note text check (char_length(outreach_note) <= 500);

-- 2. Intakesleutels: alleen de SHA-256-hash wordt bewaard.
create table intake_keys (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references workspaces(id) on delete cascade,
  label text not null default 'Claude-prospecting' check (char_length(btrim(label)) between 1 and 60),
  key_prefix text not null check (key_prefix ~ '^bpi_[A-Za-z0-9_-]{6}$'),
  key_hash text not null unique check (key_hash ~ '^[0-9a-f]{64}$'),
  created_at timestamptz not null default now(),
  revoked_at timestamptz,
  last_used_at timestamptz
);
create unique index intake_keys_one_active on intake_keys (workspace_id) where revoked_at is null;

alter table intake_keys enable row level security;
create policy intake_keys_member on intake_keys for all to authenticated
  using (is_member(workspace_id)) with check (is_member(workspace_id));

-- Kolomrechten: leden zien en beheren hun sleutels, maar kunnen de hash nooit teruglezen.
revoke all on intake_keys from public, anon, authenticated;
grant select (id, workspace_id, label, key_prefix, created_at, revoked_at, last_used_at) on intake_keys to authenticated;
grant insert (workspace_id, label, key_prefix, key_hash) on intake_keys to authenticated;
grant update (revoked_at) on intake_keys to authenticated;

-- Intrekken is definitief.
create function public.intake_keys_guard() returns trigger
language plpgsql set search_path = '' as $$
begin
  if old.revoked_at is not null then
    raise exception 'Een ingetrokken sleutel kan niet opnieuw worden geactiveerd' using errcode = '42501';
  end if;
  return new;
end;
$$;
create trigger intake_keys_guard before update on intake_keys for each row execute function public.intake_keys_guard();

-- 3. Website-normalisatie, identiek aan websiteKey/canonicalWebsite in src/lib/intake.ts.
--    Opslag: schema en host in kleine letters, pad/query exact. Ontdubbelen: host (zonder www.) + exact pad,
--    zonder query, hash en afsluitende slash, zodat verschillende profielen op één domein apart blijven.
create function public.website_canonical(p text) returns text
language sql immutable set search_path = '' as $$
  select case when m is null then null else lower(m[1]) || '://' || lower(m[2]) || m[3] end
  from (select regexp_match(p, '^([A-Za-z][A-Za-z0-9+.-]*)://([^/?#]+)(.*)$') as m) s
$$;
create function public.website_key(p text) returns text
language sql immutable set search_path = '' as $$
  select case when m is null then null else regexp_replace(lower(m[1]), '^www\.', '') || regexp_replace(m[2], '/+$', '') end
  from (select regexp_match(p, '^[A-Za-z][A-Za-z0-9+.-]*://([^/?#]+)([^?#]*)') as m) s
$$;

-- 4. Intake-RPC. SECURITY INVOKER: alleen aanroepbaar door service_role, en uitsluitend vanuit de Supabase Edge
--    Function prospect-intake (die eerst het bpi_-token controleert). Werkruimte uit de sleutel, zelfde slot als
--    import_prospects, max. 10 nieuwe per kalenderdag in Paramaribo. Anon en authenticated kunnen haar niet aanroepen.
create function public.intake_prospects(p_token text, p_items jsonb) returns jsonb
language plpgsql security invoker set search_path = '' as $$
declare
  c_limit constant int := 10;
  v_key_id uuid;
  v_ws uuid;
  v_today date := (now() at time zone 'America/Paramaribo')::date;
  v_used int;
  v_new int := 0;
  v_dup int := 0;
  v_over int := 0;
  v_i int := -1;
  r jsonb;
  k jsonb;
  v_name text; v_loc text; v_reason text; v_industry text; v_service public.service_type;
  v_src text; v_checked date;
  v_phone text; v_e164 text; v_wa boolean; v_email text; v_ig text; v_web text; v_site text;
  v_contact uuid;
begin
  if p_token is null or p_token !~ '^bpi_[A-Za-z0-9_-]{43}$' then
    raise exception 'unauthorized' using errcode = '28000';
  end if;
  select id, workspace_id into v_key_id, v_ws from public.intake_keys
    where key_hash = encode(sha256(convert_to(p_token, 'UTF8')), 'hex') and revoked_at is null;
  if v_key_id is null then
    raise exception 'unauthorized' using errcode = '28000';
  end if;
  if jsonb_typeof(p_items) is distinct from 'array' or jsonb_array_length(p_items) not between 1 and c_limit then
    raise exception 'invalid_batch' using errcode = '22023';
  end if;

  perform pg_advisory_xact_lock(hashtextextended('import_prospects:' || v_ws::text, 0));
  -- Opnieuw controleren ná het werkruimteslot, met row-lock: een intrekking of rotatie die intussen is vastgelegd
  -- eindigt als 401; een intrekking die nog loopt wacht tot deze intake klaar is.
  perform 1 from public.intake_keys where id = v_key_id and revoked_at is null for update;
  if not found then
    raise exception 'unauthorized' using errcode = '28000';
  end if;
  select count(*) into v_used from public.contacts
    where workspace_id = v_ws and origin = 'intake' and (created_at at time zone 'America/Paramaribo')::date = v_today;

  for r in select value from jsonb_array_elements(p_items) loop
    v_i := v_i + 1;
    if jsonb_typeof(r) is distinct from 'object' then raise exception 'invalid_item %', v_i using errcode = '22023'; end if;
    k := r->'contact';
    -- Strikt contract: geen onbekende velden, tekstvelden zijn strings, whatsapp is een boolean.
    if exists (select 1 from jsonb_object_keys(r) f where f not in
                 ('company','industry','location','service_fit','fit_reason','source_url','source_checked_on','contact'))
       or exists (select 1 from unnest(array['company','location','service_fit','fit_reason','source_url','source_checked_on']) f
                  where jsonb_typeof(r->f) is distinct from 'string')
       or (r ? 'industry' and (jsonb_typeof(r->'industry') is distinct from 'string' or btrim(r->>'industry') = ''))
       or jsonb_typeof(k) is distinct from 'object'
       or exists (select 1 from jsonb_object_keys(k) f where f not in ('phone','whatsapp','email','instagram','website'))
       or exists (select 1 from unnest(array['phone','email','instagram','website']) f
                  where k ? f and (jsonb_typeof(k->f) is distinct from 'string' or btrim(k->>f) = ''))
       or (k ? 'whatsapp' and jsonb_typeof(k->'whatsapp') is distinct from 'boolean') then
      raise exception 'invalid_item %', v_i using errcode = '22023';
    end if;
    v_name := btrim(r->>'company');
    v_loc := btrim(r->>'location');
    v_reason := btrim(r->>'fit_reason');
    v_industry := nullif(btrim(r->>'industry'), '');
    v_src := btrim(r->>'source_url');
    if v_name is null or char_length(v_name) not between 2 and 120
       or v_loc is null or char_length(v_loc) not between 2 and 200
       or v_reason is null or char_length(v_reason) not between 10 and 500
       or char_length(coalesce(v_industry, '')) > 80
       or concat(v_name, v_loc, v_reason, v_industry) ~ '[[:cntrl:]]'
       or r->>'service_fit' is null or r->>'service_fit' not in ('booking','bestel','reservering','webshop','website')
       or v_src is null or char_length(v_src) > 2000 or v_src !~* '^https?://[a-z0-9.-]+\.[a-z]{2,}(:[0-9]{1,5})?([/?#][^[:space:]]*)?$'
       or r->>'source_checked_on' !~ '^\d{4}-\d{2}-\d{2}$' then
      raise exception 'invalid_item %', v_i using errcode = '22023';
    end if;
    v_service := (r->>'service_fit')::public.service_type;
    begin
      v_checked := (r->>'source_checked_on')::date;
    exception when others then
      raise exception 'invalid_item %', v_i using errcode = '22023';
    end;
    if v_checked > v_today or v_checked < v_today - 30 then raise exception 'invalid_item %', v_i using errcode = '22023'; end if;

    v_phone := nullif(btrim(k->>'phone'), '');
    v_e164 := public.normalize_phone(v_phone);
    v_wa := case when v_phone is null then null else coalesce((k->>'whatsapp')::boolean, false) end;
    v_email := lower(nullif(btrim(k->>'email'), ''));
    v_ig := nullif(btrim(k->>'instagram'), '');
    v_web := public.website_canonical(nullif(btrim(k->>'website'), ''));
    v_site := public.website_key(v_web);
    if (v_phone is not null and (char_length(v_phone) > 40 or v_e164 is null))
       or (v_ig is not null and v_ig !~ '^@?[A-Za-z0-9._]{1,30}$')
       or (v_email is not null and (char_length(v_email) > 254 or v_email !~ '^[^@[:space:]]+@[^@[:space:]]+\.[a-z]{2,}$'))
       or (v_web is not null and (char_length(v_web) > 300 or v_web !~* '^https?://[a-z0-9.-]+\.[a-z]{2,}(:[0-9]{1,5})?([/?#][^[:space:]]*)?$'))
       or coalesce(v_e164, v_email, v_ig, v_web) is null then
      raise exception 'invalid_item %', v_i using errcode = '22023';
    end if;
    v_ig := lower(ltrim(v_ig, '@'));

    -- Dubbel: zelfde nummer, e-mail, Instagram, bedrijfssite (host + pad) of naam in deze werkruimte. Bestaande gegevens blijven onaangeroerd.
    if exists (
      select 1 from public.contacts x where x.workspace_id = v_ws and (
        (v_e164 is not null and x.phone_e164 = v_e164)
        or (v_email is not null and lower(btrim(x.email)) = v_email)
        or (v_ig is not null and lower(ltrim(btrim(x.instagram), '@')) = v_ig)
        or (v_site is not null and public.website_key(x.website) = v_site)
        or lower(btrim(x.name)) = lower(v_name)
      )
    ) then
      v_dup := v_dup + 1;
      continue;
    end if;
    if v_used + v_new >= c_limit then
      v_over := v_over + 1;
      continue;
    end if;

    insert into public.contacts (workspace_id, name, industry, location, phone, whatsapp_ok, email, instagram, website,
                                 source_channel, source_url, source_checked_on, pitch, source_status, origin)
    values (v_ws, v_name, v_industry, v_loc, v_phone, v_wa, v_email, v_ig, v_web,
            (case when v_wa then 'whatsapp' when v_email is not null then 'mail' when v_phone is not null then 'telefoon'
                  when v_ig is not null then 'instagram' end)::public.channel,
            v_src, v_checked, v_reason, 'Claude-intake', 'intake')
    returning id into v_contact;
    insert into public.deals (workspace_id, contact_id, stage, service, next_action, next_action_date)
    values (v_ws, v_contact, 'nieuw', v_service, 'Kanaal en aanpak kiezen', v_today);
    v_new := v_new + 1;
  end loop;

  update public.intake_keys set last_used_at = now() where id = v_key_id;
  return jsonb_build_object('dag', v_today, 'ontvangen', jsonb_array_length(p_items), 'nieuw', v_new, 'dubbel', v_dup,
                            'limiet', v_over, 'resterend_vandaag', greatest(0, c_limit - v_used - v_new));
end;
$$;

-- 5. Sleutelrotatie, atomair: vorige intrekken én nieuwe hash invoegen in één transactie.
--    Security invoker: RLS en kolomrechten van de ingelogde gebruiker gelden; plus een expliciete lidcontrole en
--    hetzelfde werkruimteslot als intake/import. Mislukt de insert, dan blijft de vorige sleutel gewoon werken.
create function public.rotate_intake_key(p_workspace uuid, p_prefix text, p_hash text, p_label text default 'Claude-prospecting')
returns uuid
language plpgsql security invoker set search_path = '' as $$
declare
  v_id uuid;
begin
  if p_workspace is null or not coalesce(public.is_member(p_workspace), false) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  perform pg_advisory_xact_lock(hashtextextended('import_prospects:' || p_workspace::text, 0));
  update public.intake_keys set revoked_at = now() where workspace_id = p_workspace and revoked_at is null;
  insert into public.intake_keys (workspace_id, label, key_prefix, key_hash)
  values (p_workspace, coalesce(nullif(btrim(p_label), ''), 'Claude-prospecting'), p_prefix, p_hash)
  returning id into v_id;
  return v_id;
end;
$$;

-- 6. Rechten. Intake: alleen de bestaande rol service_role (Edge Function), met precies wat de RPC nodig heeft.
--    Anon krijgt voor deze feature niets; authenticated alleen sleutelbeheer (zie hierboven) en rotatie.
revoke execute on function public.intake_prospects(text, jsonb) from public, anon, authenticated;
grant execute on function public.intake_prospects(text, jsonb) to service_role;
revoke all on intake_keys from service_role;
grant select (id, workspace_id, key_hash, revoked_at) on intake_keys to service_role;
grant update (last_used_at) on intake_keys to service_role; -- ook nodig voor SELECT … FOR UPDATE
grant select, insert on contacts to service_role;
grant insert on deals to service_role;
grant execute on function public.normalize_phone(text) to service_role;
revoke execute on function public.intake_keys_guard() from public, anon, authenticated;
revoke execute on function public.rotate_intake_key(uuid, text, text, text) from public, anon;
grant execute on function public.rotate_intake_key(uuid, text, text, text) to authenticated;
revoke execute on function public.website_canonical(text) from public, anon, authenticated;
revoke execute on function public.website_key(text) from public, anon, authenticated;
grant execute on function public.website_canonical(text), public.website_key(text) to service_role;
