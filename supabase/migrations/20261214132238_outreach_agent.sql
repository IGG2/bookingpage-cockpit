create table public.outreach_agent_settings (
  workspace_id uuid primary key references public.workspaces(id) on delete cascade,
  automatic boolean not null default false
);

create table public.outreach_enrollments (
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  contact_id uuid not null references public.contacts(id) on delete cascade,
  deal_id uuid not null references public.deals(id) on delete cascade,
  phone text not null,
  consent text not null check (length(trim(consent)) between 5 and 500),
  starts_on date not null,
  enrolled_at timestamptz not null default now(),
  paused boolean not null default false,
  primary key (workspace_id, contact_id)
);

create table public.outreach_deliveries (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  contact_id uuid not null references public.contacts(id) on delete cascade,
  deal_id uuid not null references public.deals(id) on delete cascade,
  segment text not null check (segment in ('warm','cold')),
  day date not null,
  status text not null default 'processing' check (status in ('processing','accepted','delivered','read','failed','unknown','skipped')),
  provider_id text unique,
  created_at timestamptz not null default now(),
  unique(workspace_id, contact_id, day)
);

create table public.outreach_optouts (
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  phone text not null,
  created_at timestamptz not null default now(),
  primary key (workspace_id, phone)
);

create schema if not exists private;
create table private.outreach_keys (
  workspace_id uuid primary key references public.workspaces(id) on delete cascade,
  secret_hash bytea not null check (octet_length(secret_hash) = 32)
);

do $policy$
declare t text;
begin
  foreach t in array array['outreach_agent_settings','outreach_enrollments','outreach_deliveries','outreach_optouts'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from public, anon, authenticated', t);
    execute format('grant select on public.%I to authenticated', t);
    execute format('create policy member_read on public.%I for select to authenticated using (public.is_member(workspace_id))', t);
  end loop;
  foreach t in array array['outreach_agent_settings','outreach_enrollments'] loop
    execute format('grant insert, update on public.%I to authenticated', t);
    execute format('create policy member_insert on public.%I for insert to authenticated with check (public.is_member(workspace_id))', t);
    execute format('create policy member_update on public.%I for update to authenticated using (public.is_member(workspace_id)) with check (public.is_member(workspace_id))', t);
  end loop;
end $policy$;

create function private.outreach_auth(p_workspace uuid, p_key text) returns void
language plpgsql stable set search_path = '' as $$
begin
  if length(p_key) is distinct from 64 or not exists (
    select 1 from private.outreach_keys k where k.workspace_id = p_workspace
      and k.secret_hash = pg_catalog.sha256(pg_catalog.convert_to(p_key,'UTF8'))
  ) then raise exception 'Ongeldige agentsleutel' using errcode = '42501'; end if;
end $$;

-- Geeft alleen verstuurbare opvolgingen terug. Gebruikt ook de handmatige contacthistorie.
create function private.outreach_candidates(p_workspace uuid, p_at timestamptz)
returns table(contact_id uuid, deal_id uuid, segment text, phone text, company text, starts_on date)
language sql stable set search_path = '' as $$
  select e.contact_id, e.deal_id, s.segment, e.phone, c.name, e.starts_on
  from public.outreach_enrollments e
  join public.contacts c on c.workspace_id = e.workspace_id and c.id = e.contact_id
  join public.deals d on d.workspace_id = e.workspace_id and d.id = e.deal_id and d.contact_id = c.id
  cross join lateral (select case when d.stage in ('gesprek','demo','offerte') then 'warm' else 'cold' end as segment) s
  where e.workspace_id = p_workspace and not e.paused
    and c.phone_e164 = e.phone and c.whatsapp_ok is distinct from false
    and (d.outreach_channel is null or d.outreach_channel = 'whatsapp')
    and d.stage not in ('gewonnen','verloren')
    and e.starts_on <= (p_at at time zone 'America/Paramaribo')::date
    and not exists (select 1 from public.outreach_optouts o where o.workspace_id = p_workspace and o.phone = e.phone)
    and not exists (
      select 1 from public.touchpoints t where t.workspace_id = p_workspace and t.contact_id = e.contact_id
      and ((t.at >= e.enrolled_at and (t.direction = 'in' or t.replied))
        or (t.direction = 'uit' and t.at > p_at - case when s.segment = 'warm' then interval '3 days' else interval '7 days' end))
    )
    and not exists (
      select 1 from public.outreach_deliveries m where m.workspace_id = p_workspace and m.contact_id = e.contact_id
      and (m.status in ('processing','unknown')
        or (m.status = 'failed' and m.created_at >= e.enrolled_at)
        or (m.status <> 'skipped' and m.created_at > p_at - case when s.segment = 'warm' then interval '3 days' else interval '7 days' end))
    )
    and (select count(*) from public.outreach_deliveries m
      where m.workspace_id = p_workspace and m.contact_id = e.contact_id and m.status in ('accepted','delivered','read'))
      < case when s.segment = 'warm' then 2 else 1 end
$$;

create function public.outreach_claim(p_workspace uuid, p_key text, p_warm boolean, p_cold boolean)
returns table(id uuid, segment text)
language plpgsql security definer set search_path = '' as $$
declare v_day date := (now() at time zone 'America/Paramaribo')::date;
begin
  perform private.outreach_auth(p_workspace,p_key);
  perform pg_advisory_xact_lock(hashtextextended('outreach:' || p_workspace::text, 0));
  update public.outreach_deliveries set status='unknown'
    where workspace_id=p_workspace and status='processing' and created_at < now()-interval '15 minutes';
  if not exists (select 1 from public.outreach_agent_settings where workspace_id=p_workspace and automatic) then return; end if;
  return query
    insert into public.outreach_deliveries as m (workspace_id,contact_id,deal_id,segment,day)
    select p_workspace,c.contact_id,c.deal_id,c.segment,v_day from private.outreach_candidates(p_workspace,now()) c
    where ((p_warm and c.segment='warm') or (p_cold and c.segment='cold'))
      and not exists (select 1 from public.outreach_deliveries v where v.workspace_id=p_workspace and v.contact_id=c.contact_id and v.day=v_day)
    order by (c.segment='warm') desc,c.starts_on,c.contact_id
    limit greatest(0,10-(select count(*)::int from public.outreach_deliveries v where v.workspace_id=p_workspace and v.day=v_day))
    on conflict (workspace_id,contact_id,day) do nothing returning m.id,m.segment;
end $$;

-- Controle vlak voor het netwerkverzoek. De claim zelf mag de opvolging niet uitsluiten.
create function public.outreach_recipient(p_workspace uuid, p_key text, p_id uuid)
returns table(phone text, company text)
language plpgsql security definer set search_path = '' as $$
begin
  perform private.outreach_auth(p_workspace,p_key);
  if not exists (select 1 from public.outreach_agent_settings where workspace_id=p_workspace and automatic) then return; end if;
  return query
    select e.phone,c.name from public.outreach_deliveries m
    join public.outreach_enrollments e on e.workspace_id=m.workspace_id and e.contact_id=m.contact_id and e.deal_id=m.deal_id
    join public.contacts c on c.workspace_id=e.workspace_id and c.id=e.contact_id and c.phone_e164=e.phone
    join public.deals d on d.workspace_id=m.workspace_id and d.id=m.deal_id and d.contact_id=m.contact_id
    where m.workspace_id=p_workspace and m.id=p_id and m.status='processing' and not e.paused
      and e.enrolled_at <= m.created_at and c.whatsapp_ok is distinct from false
      and (d.outreach_channel is null or d.outreach_channel='whatsapp')
      and d.stage not in ('gewonnen','verloren')
      and m.segment = case when d.stage in ('gesprek','demo','offerte') then 'warm' else 'cold' end
      and not exists (select 1 from public.outreach_optouts o where o.workspace_id=p_workspace and o.phone=e.phone)
      and not exists (select 1 from public.touchpoints t where t.workspace_id=p_workspace and t.contact_id=e.contact_id and t.at >= m.created_at);
end $$;

create function public.outreach_finish(p_workspace uuid,p_key text,p_id uuid,p_status text,p_provider text)
returns void language plpgsql security definer set search_path = '' as $$
declare v public.outreach_deliveries;
begin
  perform private.outreach_auth(p_workspace,p_key);
  if p_status not in ('accepted','failed','unknown','skipped') or (p_status='accepted' and p_provider is null)
    then raise exception 'Ongeldige verzenduitkomst'; end if;
  update public.outreach_deliveries set status=p_status,provider_id=p_provider
  where workspace_id=p_workspace and id=p_id and status='processing' returning * into v;
  if v.id is not null and p_status='accepted' then
    insert into public.touchpoints(workspace_id,contact_id,deal_id,channel,direction,note,client_ref)
    values(p_workspace,v.contact_id,v.deal_id,'whatsapp','uit','WhatsApp-opvolging door de agent',v.id)
    on conflict (workspace_id,client_ref) do nothing;
  end if;
end $$;

create function public.outreach_webhook(p_workspace uuid,p_key text,p_event text,p_status text,p_phone text,p_at timestamptz,p_stop boolean)
returns void language plpgsql security definer set search_path = '' as $$
declare v_contact uuid;
begin
  perform private.outreach_auth(p_workspace,p_key);
  if p_status in ('delivered','read','failed') then
    update public.outreach_deliveries set status=p_status, provider_id=coalesce(provider_id,p_event)
      where workspace_id=p_workspace and provider_id=p_event
      and (status='accepted' or (status='delivered' and p_status='read'));
  elsif p_status='incoming' and length(p_event) between 1 and 256 then
    select id into v_contact from public.contacts where workspace_id=p_workspace and phone_e164=p_phone;
    if p_stop then
      insert into public.outreach_optouts(workspace_id,phone) values(p_workspace,p_phone) on conflict do nothing;
    end if;
    if v_contact is not null then
      insert into public.touchpoints(workspace_id,contact_id,channel,direction,note,replied,at,client_ref)
      values(p_workspace,v_contact,'whatsapp','in',case when p_stop then 'WhatsApp-afmelding' else 'WhatsApp-reactie ontvangen' end,true,least(p_at,now()),md5(p_event)::uuid)
      on conflict (workspace_id,client_ref) do nothing;
    end if;
  end if;
end $$;

-- These RPCs authenticate against a high-entropy, workspace-scoped key before accessing records.
revoke all on function public.outreach_claim(uuid,text,boolean,boolean), public.outreach_recipient(uuid,text,uuid),
  public.outreach_finish(uuid,text,uuid,text,text), public.outreach_webhook(uuid,text,text,text,text,timestamptz,boolean) from public, anon, authenticated;
grant execute on function public.outreach_claim(uuid,text,boolean,boolean), public.outreach_recipient(uuid,text,uuid),
  public.outreach_finish(uuid,text,uuid,text,text), public.outreach_webhook(uuid,text,text,text,text,timestamptz,boolean) to anon;
