alter table public.outreach_enrollments
  add column purpose text not null default 'followup' check (purpose in ('followup','booking_pitch'));
alter table public.outreach_deliveries
  add column purpose text not null default 'followup' check (purpose in ('followup','booking_pitch'));

-- Alleen een eerste boekingssysteempitch. De claim van het huidige bericht mag worden
-- uitgesloten bij de laatste controle vlak vóór verzending.
create function private.outreach_pitch_candidates(p_workspace uuid, p_at timestamptz, p_ignore uuid default null)
returns table(contact_id uuid, deal_id uuid, phone text, company text, industry text, starts_on date, priority text)
language sql stable set search_path = '' as $$
  select e.contact_id,e.deal_id,e.phone,c.name,c.industry,e.starts_on,c.priority
  from public.outreach_enrollments e
  join public.contacts c on c.workspace_id=e.workspace_id and c.id=e.contact_id and c.phone_e164=e.phone
  join public.deals d on d.workspace_id=e.workspace_id and d.id=e.deal_id and d.contact_id=e.contact_id
  where e.workspace_id=p_workspace and e.purpose='booking_pitch' and not e.paused
    and e.starts_on <= (p_at at time zone 'America/Paramaribo')::date
    and c.whatsapp_ok is distinct from false and c.booking_system is distinct from 'heeft'
    and (d.outreach_channel is null or d.outreach_channel='whatsapp')
    and d.stage in ('nieuw','prospect') and (d.service is null or d.service='booking')
    and not exists (select 1 from public.outreach_optouts o where o.workspace_id=p_workspace and o.phone=e.phone)
    and not exists (select 1 from public.touchpoints t where t.workspace_id=p_workspace and t.contact_id=e.contact_id
      and (t.direction='uit' or t.at>=e.enrolled_at))
    and not exists (select 1 from public.outreach_deliveries m where m.workspace_id=p_workspace and m.contact_id=e.contact_id
      and m.id is distinct from p_ignore and (m.status in ('processing','unknown','accepted','delivered','read') or (m.status='failed' and m.created_at>=e.enrolled_at)))
$$;

create function public.outreach_pitch_ready(p_workspace uuid)
returns integer language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_member(p_workspace) then raise exception 'Geen toegang tot deze werkruimte' using errcode='42501'; end if;
  return (
    select count(*)::int from private.outreach_pitch_candidates(p_workspace,now()) c
    where not exists (
      select 1 from public.outreach_deliveries d where d.workspace_id=p_workspace and d.contact_id=c.contact_id
        and d.day=(now() at time zone 'America/Paramaribo')::date
    )
  );
end $$;
revoke all on function public.outreach_pitch_ready(uuid) from public, anon, authenticated;
grant execute on function public.outreach_pitch_ready(uuid) to authenticated;

-- Bouw de batch opnieuw op uit de nieuwste contacthistorie. Eerste pitches gaan voor.
-- Beide soorten delen een harde daglimiet van tien claims, ook bij gelijktijdige runs.
create function public.outreach_claim_bookings(p_workspace uuid,p_key text,p_warm boolean,p_cold boolean,p_pitch boolean)
returns table(id uuid,segment text,purpose text)
language plpgsql security definer set search_path = '' as $$
declare v_day date := (now() at time zone 'America/Paramaribo')::date;
begin
  perform private.outreach_auth(p_workspace,p_key);
  perform pg_advisory_xact_lock(hashtextextended('outreach:' || p_workspace::text,0));
  update public.outreach_deliveries set status='unknown'
    where workspace_id=p_workspace and status='processing' and created_at < now()-interval '15 minutes';
  if not exists (select 1 from public.outreach_agent_settings s where s.workspace_id=p_workspace and s.automatic) then return; end if;
  return query
    insert into public.outreach_deliveries as m(workspace_id,contact_id,deal_id,segment,day,purpose)
    select p_workspace,q.contact_id,q.deal_id,q.segment,v_day,q.purpose
    from (
      select c.contact_id,c.deal_id,'cold'::text as segment,'booking_pitch'::text as purpose,c.starts_on,c.priority
      from private.outreach_pitch_candidates(p_workspace,now()) c where p_pitch
      union all
      select c.contact_id,c.deal_id,c.segment,'followup',c.starts_on,null::text
      from private.outreach_candidates(p_workspace,now()) c
      join public.outreach_enrollments e on e.workspace_id=p_workspace and e.contact_id=c.contact_id and e.purpose='followup'
      where (p_warm and c.segment='warm') or (p_cold and c.segment='cold')
    ) q
    where not exists (select 1 from public.outreach_deliveries d where d.workspace_id=p_workspace and d.contact_id=q.contact_id and d.day=v_day)
    order by (q.purpose='booking_pitch') desc,(q.segment='warm') desc,q.starts_on,q.priority nulls last,q.contact_id
    limit greatest(0,10-(select count(*)::int from public.outreach_deliveries d where d.workspace_id=p_workspace and d.day=v_day))
    on conflict (workspace_id,contact_id,day) do nothing
    returning m.id,m.segment,m.purpose;
end $$;

create function public.outreach_pitch_recipient(p_workspace uuid,p_key text,p_id uuid)
returns table(phone text,company text,industry text)
language plpgsql security definer set search_path = '' as $$
begin
  perform private.outreach_auth(p_workspace,p_key);
  if not exists (select 1 from public.outreach_agent_settings s where s.workspace_id=p_workspace and s.automatic) then return; end if;
  return query
    select c.phone,c.company,c.industry from public.outreach_deliveries m
    join private.outreach_pitch_candidates(p_workspace,now(),p_id) c on c.contact_id=m.contact_id and c.deal_id=m.deal_id
    join public.outreach_enrollments e on e.workspace_id=m.workspace_id and e.contact_id=m.contact_id
    where m.workspace_id=p_workspace and m.id=p_id and m.purpose='booking_pitch' and m.status='processing'
      and e.enrolled_at<=m.created_at;
end $$;
revoke all on function public.outreach_claim_bookings(uuid,text,boolean,boolean,boolean),
  public.outreach_pitch_recipient(uuid,text,uuid) from public, anon, authenticated;
grant execute on function public.outreach_claim_bookings(uuid,text,boolean,boolean,boolean),
  public.outreach_pitch_recipient(uuid,text,uuid) to anon;

create or replace function public.outreach_finish(p_workspace uuid,p_key text,p_id uuid,p_status text,p_provider text)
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
    values(p_workspace,v.contact_id,v.deal_id,'whatsapp','uit',
      case when v.purpose='booking_pitch' then 'Eerste WhatsApp-pitch voor boekingssysteem met twee demo’s' else 'WhatsApp-opvolging door de agent' end,v.id)
    on conflict (workspace_id,client_ref) do nothing;
    if v.purpose='booking_pitch' then
      update public.deals set stage='benaderd' where workspace_id=p_workspace and id=v.deal_id and stage in ('nieuw','prospect');
    end if;
  end if;
end $$;
