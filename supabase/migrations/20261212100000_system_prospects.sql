-- Salons die al een boekingssysteem gebruiken (tabblad "Salons met boekingssysteem"): toelichting per contact
-- en een atomaire import zonder telefoonnummer. Security invoker: RLS en lidmaatschap blijven gelden.

alter table contacts
  add column booking_system_note text check (char_length(booking_system_note) <= 1000);

create function public.import_system_prospects(p_workspace uuid, p_rows jsonb) returns jsonb
language plpgsql security invoker set search_path = '' as $$
declare
  r jsonb;
  v_key text;
  v_name text; v_sys text; v_note text; v_pitch text; v_loc text; v_ind text; v_url text; v_ref text;
  v_service public.service_type;
  v_contact uuid;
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
  -- Zelfde slot als import_prospects en de intake: imports in één werkruimte lopen na elkaar.
  perform pg_advisory_xact_lock(hashtextextended('import_prospects:' || p_workspace::text, 0));

  for r in select value from jsonb_array_elements(p_rows) loop
    v_name := btrim(r->>'name');
    v_sys := btrim(r->>'system_name');
    v_note := btrim(r->>'note');
    v_pitch := nullif(btrim(r->>'pitch'), '');
    v_loc := nullif(btrim(r->>'location'), '');
    v_ind := nullif(btrim(r->>'industry'), '');
    v_url := nullif(btrim(r->>'source_url'), '');
    v_ref := nullif(btrim(r->>'source_ref'), '');
    if jsonb_typeof(r) is distinct from 'object'
       or v_name is null or char_length(v_name) not between 1 and 120
       or v_sys is null or char_length(v_sys) not between 1 and 60
       or v_note is null or char_length(v_note) not between 1 and 1000
       or char_length(coalesce(v_pitch, '')) > 500 or char_length(coalesce(v_loc, '')) > 200
       or char_length(coalesce(v_ind, '')) > 80 or char_length(coalesce(v_ref, '')) > 40
       or (v_url is not null and (char_length(v_url) > 2000 or v_url !~* '^https?://[a-z0-9.-]+\.[a-z]{2,}(:[0-9]{1,5})?([/?#][^[:space:]]*)?$'))
       or coalesce(r->>'service', '') not in ('booking', 'website') then
      raise exception 'Ongeldige importrij %', coalesce(v_name, '?') using errcode = '22023';
    end if;
    v_service := (r->>'service')::public.service_type;

    -- Zelfde volgorde als matchSystemContact in src/lib/system-prospects.ts: bron-ID, profiellink, naam.
    v_contact := null;
    if v_ref is not null then
      select id into v_contact from public.contacts c where c.workspace_id = p_workspace and upper(c.source_id) = upper(v_ref) limit 1;
    end if;
    if v_contact is null and v_url is not null then
      -- Profiellink-sleutel zoals public.website_key (host zonder www. + pad, zonder query/hash/slash). Die functie
      -- blijft bewust alleen voor service_role; daarom hier dezelfde regel inline.
      v_key := (select regexp_replace(lower(m[1]), '^www\.', '') || regexp_replace(m[2], '/+$', '')
                from regexp_match(v_url, '^[A-Za-z][A-Za-z0-9+.-]*://([^/?#]+)([^?#]*)') m);
      select c.id into v_contact from public.contacts c
        cross join lateral (select regexp_match(c.source_url, '^[A-Za-z][A-Za-z0-9+.-]*://([^/?#]+)([^?#]*)') as a,
                                   regexp_match(c.website, '^[A-Za-z][A-Za-z0-9+.-]*://([^/?#]+)([^?#]*)') as b) k
        where c.workspace_id = p_workspace and v_key is not null
          and (regexp_replace(lower(k.a[1]), '^www\.', '') || regexp_replace(k.a[2], '/+$', '') = v_key
            or regexp_replace(lower(k.b[1]), '^www\.', '') || regexp_replace(k.b[2], '/+$', '') = v_key)
        order by c.created_at, c.id limit 1;
    end if;
    if v_contact is null then
      select id into v_contact from public.contacts c where c.workspace_id = p_workspace and lower(btrim(c.name)) = lower(v_name)
        order by c.created_at, c.id limit 1;
    end if;

    if v_contact is not null then
      -- Bestaand: niets overschrijven. Alleen lege velden aanvullen; een handmatig gekozen segment blijft staan.
      v_existing := v_existing + 1;
      update public.contacts c set
        booking_system = coalesce(c.booking_system, 'heeft'),
        booking_system_name = coalesce(c.booking_system_name, left(v_sys, 60)),
        booking_system_note = coalesce(c.booking_system_note, v_note),
        pitch = coalesce(c.pitch, v_pitch),
        location = coalesce(c.location, v_loc),
        industry = coalesce(c.industry, v_ind),
        source_url = coalesce(c.source_url, v_url)
      where c.id = v_contact;
    else
      insert into public.contacts (workspace_id, name, industry, location, pitch, source_url,
                                   booking_system, booking_system_name, booking_system_note, source_status)
      values (p_workspace, v_name, v_ind, v_loc, v_pitch, v_url, 'heeft', left(v_sys, 60), v_note, 'Heeft systeem')
      returning id into v_new;
      insert into public.deals (workspace_id, contact_id, stage, service)
      values (p_workspace, v_new, 'prospect', v_service);
      v_inserted := v_inserted + 1;
    end if;
  end loop;

  return jsonb_build_object('inserted', v_inserted, 'existing', v_existing);
end;
$$;

revoke execute on function public.import_system_prospects(uuid, jsonb) from public, anon;
grant execute on function public.import_system_prospects(uuid, jsonb) to authenticated;
