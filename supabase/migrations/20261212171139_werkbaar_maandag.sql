-- Werkbaar voor maandag 14-12-2026.
-- 1. Contactmoment vastleggen als één handeling: contactmoment, fase en bevestigde vervolgactie samen, voor één deal,
--    idempotent op een client-referentie (dubbele klik of retry levert één contactmoment op).
-- 2. Logboek van de dagelijkse Claude-intake (ook runs met nul nieuwe prospects), alleen-lezen voor leden.

-- 1a. Contactmoment hoort bij een deal (optioneel) en draagt een eenmalige referentie van de client.
alter table touchpoints
  add column deal_id uuid,
  add column client_ref uuid;
-- Alleen een deal uit dezelfde werkruimte (samengestelde FK, naast RLS), zoals bij betalingen.
alter table touchpoints add constraint touchpoints_deal_same_workspace
  foreign key (deal_id, workspace_id) references deals (id, workspace_id) on delete set null (deal_id);
-- Gewone unieke sleutel (NULL's blijven toegestaan), zodat ook upsert/on conflict op (workspace_id, client_ref) werkt.
alter table touchpoints add constraint touchpoints_client_ref_key unique (workspace_id, client_ref);
create index touchpoints_deal_idx on touchpoints (deal_id) where deal_id is not null;

-- 1b. RPC: security invoker, dus RLS en rechten van de ingelogde gebruiker gelden. De werkruimte volgt uit de deal,
--     nooit uit de aanvrager. Kanaalkeuze en contactinstructie (outreach_channel/outreach_note) blijven onaangeroerd.
create function public.log_contact_moment(
  p_deal uuid, p_ref uuid, p_channel public.channel, p_direction public.touch_direction, p_note text, p_replied boolean,
  p_stage public.deal_stage, p_next_action text, p_next_date date
) returns jsonb
language plpgsql security invoker set search_path = '' as $$
declare
  v_ws uuid;
  v_contact uuid;
  v_tp uuid;
  v_stage public.deal_stage;
  v_today date := (now() at time zone 'America/Paramaribo')::date;
begin
  if p_ref is null or p_deal is null or p_channel is null or p_direction is null then
    raise exception 'invalid_input' using errcode = '22023';
  end if;
  select workspace_id, contact_id, stage into v_ws, v_contact, v_stage from public.deals where id = p_deal for update;
  if v_ws is null or not coalesce(public.is_member(v_ws), false) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  -- Al vastgelegd met deze referentie (retry of dubbele klik): niets opnieuw doen.
  select id into v_tp from public.touchpoints where workspace_id = v_ws and client_ref = p_ref;
  if v_tp is not null then
    return jsonb_build_object('touchpoint', v_tp, 'herhaald', true);
  end if;
  if v_stage in ('gewonnen', 'verloren') then
    raise exception 'deal_closed' using errcode = '22023';
  end if;
  if p_stage is null or p_stage in ('gewonnen', 'verloren')
     or p_next_action is null or char_length(btrim(p_next_action)) not between 2 and 200 or p_next_action ~ '[[:cntrl:]]'
     or p_next_date is null or p_next_date < v_today or p_next_date > v_today + 365
     or char_length(coalesce(p_note, '')) > 1000 then
    raise exception 'invalid_input' using errcode = '22023';
  end if;
  insert into public.touchpoints (workspace_id, contact_id, deal_id, client_ref, channel, direction, note, replied)
  values (v_ws, v_contact, p_deal, p_ref, p_channel, p_direction, nullif(btrim(p_note), ''), coalesce(p_replied, false))
  on conflict (workspace_id, client_ref) do nothing
  returning id into v_tp;
  if v_tp is null then
    select id into v_tp from public.touchpoints where workspace_id = v_ws and client_ref = p_ref;
    return jsonb_build_object('touchpoint', v_tp, 'herhaald', true);
  end if;
  update public.deals set stage = p_stage, next_action = btrim(p_next_action), next_action_date = p_next_date where id = p_deal;
  return jsonb_build_object('touchpoint', v_tp, 'herhaald', false);
end;
$$;
revoke execute on function public.log_contact_moment(uuid, uuid, public.channel, public.touch_direction, text, boolean, public.deal_stage, text, date) from public, anon;
grant execute on function public.log_contact_moment(uuid, uuid, public.channel, public.touch_direction, text, boolean, public.deal_stage, text, date) to authenticated;

-- 2a. Logboek van intake-runs. Leden lezen; alleen de intake-RPC (service_role, via de Edge Function) schrijft.
create table intake_runs (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references workspaces(id) on delete cascade,
  key_id uuid references intake_keys(id) on delete set null,
  at timestamptz not null default now(),
  dag date not null,
  ontvangen int not null check (ontvangen between 0 and 10),
  nieuw int not null check (nieuw between 0 and 10),
  dubbel int not null check (dubbel between 0 and 10),
  limiet int not null check (limiet between 0 and 10),
  overgeslagen int check (overgeslagen between 0 and 999),
  focus_bron text check (char_length(focus_bron) <= 120),
  focus_wijk text check (char_length(focus_wijk) <= 120),
  focus_branche text check (char_length(focus_branche) <= 120),
  bronproblemen jsonb not null default '[]' check (jsonb_typeof(bronproblemen) = 'array' and jsonb_array_length(bronproblemen) <= 10),
  met_verslag boolean not null default false
);
create index intake_runs_ws_at_idx on intake_runs (workspace_id, at desc);
alter table intake_runs enable row level security;
create policy intake_runs_member_read on intake_runs for select to authenticated using (is_member(workspace_id));
revoke all on intake_runs from public, anon, authenticated, service_role;
grant select on intake_runs to authenticated;
grant insert on intake_runs to service_role;

-- 2b. Intake-RPC met optioneel verslag. Zelfde sleutel, zelfde rechten, zelfde regels; een lege lijst mét verslag
--     legt een run met nul aangeleverde prospects vast. Alleen service_role mag haar uitvoeren.
drop function public.intake_prospects(text, jsonb);
create function public.intake_prospects(p_token text, p_items jsonb, p_report jsonb default null) returns jsonb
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
  v_focus jsonb;
  v_problems jsonb := '[]'::jsonb;
  v_skipped int;
  pr jsonb;
begin
  if p_token is null or p_token !~ '^bpi_[A-Za-z0-9_-]{43}$' then
    raise exception 'unauthorized' using errcode = '28000';
  end if;
  select id, workspace_id into v_key_id, v_ws from public.intake_keys
    where key_hash = encode(sha256(convert_to(p_token, 'UTF8')), 'hex') and revoked_at is null;
  if v_key_id is null then
    raise exception 'unauthorized' using errcode = '28000';
  end if;
  -- Een lege lijst is alleen een geldige run mét verslag (bv. nul geschikte prospects gevonden). Zonder verslag is
  -- een lege lijst de sleutelcontrole van de ingang en wordt er niets vastgelegd.
  if jsonb_typeof(p_items) is distinct from 'array' or jsonb_array_length(p_items) > c_limit
     or (jsonb_array_length(p_items) = 0 and p_report is null) then
    raise exception 'invalid_batch' using errcode = '22023';
  end if;
  -- Verslag van de run: strikt, alleen vaste velden, korte teksten zonder stuurtekens.
  if p_report is not null then
    if jsonb_typeof(p_report) is distinct from 'object'
       or exists (select 1 from jsonb_object_keys(p_report) f where f not in ('focus','overgeslagen','bronproblemen')) then
      raise exception 'invalid_report' using errcode = '22023';
    end if;
    if p_report ? 'overgeslagen' then
      if jsonb_typeof(p_report->'overgeslagen') is distinct from 'number' or (p_report->>'overgeslagen') !~ '^[0-9]{1,3}$' then
        raise exception 'invalid_report' using errcode = '22023';
      end if;
      v_skipped := (p_report->>'overgeslagen')::int;
    end if;
    if p_report ? 'focus' then
      v_focus := p_report->'focus';
      if jsonb_typeof(v_focus) is distinct from 'object'
         or exists (select 1 from jsonb_object_keys(v_focus) f where f not in ('bron','wijk','branche'))
         or exists (select 1 from jsonb_each(v_focus) e where jsonb_typeof(e.value) is distinct from 'string'
                      or char_length(btrim(e.value #>> '{}')) not between 2 and 120 or (e.value #>> '{}') ~ '[[:cntrl:]]') then
        raise exception 'invalid_report' using errcode = '22023';
      end if;
    end if;
    if p_report ? 'bronproblemen' then
      if jsonb_typeof(p_report->'bronproblemen') is distinct from 'array' or jsonb_array_length(p_report->'bronproblemen') > 10 then
        raise exception 'invalid_report' using errcode = '22023';
      end if;
      for pr in select value from jsonb_array_elements(p_report->'bronproblemen') loop
        if jsonb_typeof(pr) is distinct from 'object'
           or exists (select 1 from jsonb_object_keys(pr) f where f not in ('bron','reden'))
           or jsonb_typeof(pr->'bron') is distinct from 'string' or char_length(btrim(pr->>'bron')) not between 2 and 120
           or (pr->>'bron') ~ '[[:cntrl:]]'
           or pr->>'reden' is null or pr->>'reden' not in ('niet_bereikbaar','toegang_geweigerd','geen_resultaten','verouderd','anders') then
          raise exception 'invalid_report' using errcode = '22023';
        end if;
        v_problems := v_problems || jsonb_build_array(jsonb_build_object('bron', btrim(pr->>'bron'), 'reden', pr->>'reden'));
      end loop;
    end if;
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
  insert into public.intake_runs (workspace_id, key_id, dag, ontvangen, nieuw, dubbel, limiet, overgeslagen,
                                  focus_bron, focus_wijk, focus_branche, bronproblemen, met_verslag)
  values (v_ws, v_key_id, v_today, jsonb_array_length(p_items), v_new, v_dup, v_over, v_skipped,
          btrim(v_focus->>'bron'), btrim(v_focus->>'wijk'), btrim(v_focus->>'branche'), v_problems, p_report is not null);
  return jsonb_build_object('dag', v_today, 'ontvangen', jsonb_array_length(p_items), 'nieuw', v_new, 'dubbel', v_dup,
                            'limiet', v_over, 'resterend_vandaag', greatest(0, c_limit - v_used - v_new));
end;
$$;

revoke execute on function public.intake_prospects(text, jsonb, jsonb) from public, anon, authenticated;
grant execute on function public.intake_prospects(text, jsonb, jsonb) to service_role;
