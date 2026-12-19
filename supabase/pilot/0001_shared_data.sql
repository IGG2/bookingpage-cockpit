-- ISOLATED PILOT ONLY. Not part of supabase/migrations or any deployment workflow.
create schema platform_pilot;
revoke all on schema platform_pilot from public, anon, authenticated, service_role;
create role platform_pilot_writer nologin nobypassrls;
grant usage on schema platform_pilot to platform_pilot_writer;

create table platform_pilot.businesses (
  id uuid primary key,
  name text not null check (length(name) between 1 and 120)
);
create table platform_pilot.memberships (
  business_id uuid not null references platform_pilot.businesses(id),
  user_id uuid not null references auth.users(id),
  role text not null check (role in ('owner','admin','staff','viewer')),
  active boolean not null default true,
  primary key (business_id,user_id)
);
create index pilot_memberships_user on platform_pilot.memberships(user_id,business_id);
create table platform_pilot.aggregates (
  business_id uuid not null references platform_pilot.businesses(id),
  domain text not null check (domain in ('booking','webshop','quotation')),
  version integer not null default 0 check (version >= 0),
  state jsonb not null check (jsonb_typeof(state) = 'object' and jsonb_typeof(state->'businessId') = 'string' and state ? 'businessId' and state->>'businessId' = business_id::text),
  primary key (business_id,domain)
);
create table platform_pilot.events (
  business_id uuid not null,
  domain text not null,
  version integer not null check (version > 0),
  actor_id uuid not null references auth.users(id),
  action text not null check (action in ('booking.create','booking.status','webshop.create','webshop.status','quotation.create','quotation.approve')),
  recorded_at timestamptz not null default now(),
  check (split_part(action,'.',1) = domain),
  primary key (business_id,domain,version),
  foreign key (business_id,domain) references platform_pilot.aggregates(business_id,domain)
);
alter table platform_pilot.businesses enable row level security;
alter table platform_pilot.memberships enable row level security;
alter table platform_pilot.aggregates enable row level security;
alter table platform_pilot.events enable row level security;
-- No API access. Actor/tenant settings below are set by trusted server connection only.
revoke all on all tables in schema platform_pilot from public, anon, authenticated, service_role;
grant select on platform_pilot.memberships to platform_pilot_writer;
grant select, update(version,state) on platform_pilot.aggregates to platform_pilot_writer;
grant insert on platform_pilot.events to platform_pilot_writer;
create policy writer_membership on platform_pilot.memberships for select to platform_pilot_writer
  using (business_id::text = current_setting('platform_pilot.business_id',true)
    and user_id::text = current_setting('platform_pilot.actor_id',true));
create policy writer_read on platform_pilot.aggregates for select to platform_pilot_writer
  using (business_id::text = current_setting('platform_pilot.business_id',true)
    and exists (select 1 from platform_pilot.memberships m where m.business_id = aggregates.business_id and m.active and m.role in ('owner','admin','staff')));
create policy writer_update on platform_pilot.aggregates for update to platform_pilot_writer
  using (business_id::text = current_setting('platform_pilot.business_id',true)
    and exists (select 1 from platform_pilot.memberships m where m.business_id = aggregates.business_id and m.active and m.role in ('owner','admin','staff')))
  with check (business_id::text = current_setting('platform_pilot.business_id',true)
    and exists (select 1 from platform_pilot.memberships m where m.business_id = aggregates.business_id and m.active and m.role in ('owner','admin','staff')));
create policy writer_event on platform_pilot.events for insert to platform_pilot_writer
  with check (business_id::text = current_setting('platform_pilot.business_id',true)
    and actor_id::text = current_setting('platform_pilot.actor_id',true)
    and exists (select 1 from platform_pilot.memberships m where m.business_id = events.business_id and m.active and m.role in ('owner','admin','staff')));
