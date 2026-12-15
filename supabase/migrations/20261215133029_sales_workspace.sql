alter table public.deals
  add column demo_url text,
  add column demo_sent_on date,
  add column demo_booked_on date,
  add column quote_url text;

alter table public.touchpoints
  add column sales_outcome text check (
    sales_outcome is null or (direction = 'in' and sales_outcome in ('interesse', 'prijsvraag', 'later', 'geen_interesse'))
  );
alter table public.projects add column intake_materials text;
alter table public.outreach_enrollments add column consent_on date;
alter table public.outreach_deliveries add column pitch_variant text;

-- Keep the existing template name as the recorded variant for new first pitches.
create function private.outreach_record_pitch_variant()
returns trigger language plpgsql set search_path = '' as $$
begin
  if new.purpose = 'booking_pitch' and new.pitch_variant is null then
    new.pitch_variant := 'Standaard';
  end if;
  return new;
end $$;
create trigger outreach_record_pitch_variant
before insert on public.outreach_deliveries
for each row execute function private.outreach_record_pitch_variant();

-- Legacy notes are preserved. A date and a source-backed reason must be recorded
-- before a first pitch is eligible. The existing hard daily cap and stop checks remain.
create or replace function private.outreach_pitch_candidates(p_workspace uuid, p_at timestamptz, p_ignore uuid default null)
returns table(contact_id uuid, deal_id uuid, phone text, company text, industry text, starts_on date, priority text)
language sql stable set search_path = '' as $$
  select e.contact_id,e.deal_id,e.phone,c.name,c.industry,e.starts_on,c.priority
  from public.outreach_enrollments e
  join public.contacts c on c.workspace_id=e.workspace_id and c.id=e.contact_id and c.phone_e164=e.phone
  join public.deals d on d.workspace_id=e.workspace_id and d.id=e.deal_id and d.contact_id=e.contact_id
  where e.workspace_id=p_workspace and e.purpose='booking_pitch' and not e.paused
    and e.starts_on <= (p_at at time zone 'America/Paramaribo')::date
    and e.consent_on <= (p_at at time zone 'America/Paramaribo')::date
    and nullif(btrim(c.pitch),'') is not null and nullif(btrim(c.source_url),'') is not null
    and c.whatsapp_ok is distinct from false and c.booking_system is distinct from 'heeft'
    and (d.outreach_channel is null or d.outreach_channel='whatsapp')
    and d.stage in ('nieuw','prospect') and (d.service is null or d.service='booking')
    and not exists (select 1 from public.outreach_optouts o where o.workspace_id=p_workspace and o.phone=e.phone)
    and not exists (select 1 from public.touchpoints t where t.workspace_id=p_workspace and t.contact_id=e.contact_id
      and (t.direction='uit' or t.at>=e.enrolled_at))
    and not exists (select 1 from public.outreach_deliveries m where m.workspace_id=p_workspace and m.contact_id=e.contact_id
      and m.id is distinct from p_ignore and (m.status in ('processing','unknown','accepted','delivered','read') or (m.status='failed' and m.created_at>=e.enrolled_at)))
$$;
