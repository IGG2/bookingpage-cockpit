-- Cockpit fase 1: basisschema. Elke datatabel draagt workspace_id (multi-tenant-klaar).


create type deal_stage as enum ('nieuw','benaderd','gesprek','offerte','gewonnen','verloren');
create type project_stage as enum ('intake','design','bouw','review_klant','live','onderhoud');
create type service_type as enum ('booking','bestel','reservering','webshop','website');
create type channel as enum ('whatsapp','instagram','facebook','tiktok','mail','telefoon','persoonlijk');
create type currency as enum ('SRD','USD');
create type payment_type as enum ('aanbetaling','eindbetaling','maandelijks');
create type payment_status as enum ('verwacht','ontvangen');
create type subscription_status as enum ('actief','gepauzeerd','gestopt');
create type touch_direction as enum ('in','uit');

create table workspaces (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  created_at timestamptz not null default now()
);

create table workspace_members (
  workspace_id uuid not null references workspaces(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  primary key (workspace_id, user_id)
);

create table contacts (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references workspaces(id) on delete cascade,
  name text not null,
  company text,
  industry text,
  phone text,
  email text,
  instagram text,
  source_channel channel,
  created_at timestamptz not null default now()
);

create table deals (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references workspaces(id) on delete cascade,
  contact_id uuid not null references contacts(id) on delete cascade,
  service service_type,
  value_cents bigint not null default 0 check (value_cents >= 0),
  currency currency not null default 'SRD',
  stage deal_stage not null default 'nieuw',
  probability int not null default 20 check (probability between 0 and 100),
  next_action text,
  next_action_date date,
  expected_close date,
  created_at timestamptz not null default now()
);

create table touchpoints (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references workspaces(id) on delete cascade,
  contact_id uuid not null references contacts(id) on delete cascade,
  channel channel not null,
  direction touch_direction not null,
  note text,
  replied boolean not null default false,
  at timestamptz not null default now()
);

create table projects (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references workspaces(id) on delete cascade,
  deal_id uuid references deals(id) on delete set null,
  name text not null,
  type service_type,
  stage project_stage not null default 'intake',
  deadline date,
  github_repo text,
  vercel_project text,
  live_url text,
  created_at timestamptz not null default now()
);

create table payments (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references workspaces(id) on delete cascade,
  project_id uuid references projects(id) on delete set null,
  amount_cents bigint not null check (amount_cents >= 0),
  currency currency not null,
  type payment_type not null,
  status payment_status not null,
  date date not null
);

create table subscriptions (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references workspaces(id) on delete cascade,
  contact_id uuid references contacts(id) on delete set null,
  project_id uuid references projects(id) on delete set null,
  plan text not null,
  amount_cents bigint not null check (amount_cents >= 0),
  currency currency not null,
  start_date date not null,
  status subscription_status not null default 'actief'
);

create table fx_rates (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references workspaces(id) on delete cascade,
  date date not null,
  usd_to_srd numeric(12,4) not null check (usd_to_srd > 0)
);

create table goals (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references workspaces(id) on delete cascade,
  title text not null,
  target int not null check (target > 0),
  current int not null default 0,
  deadline date not null,
  created_at timestamptz not null default now()
);

create table routine_checks (
  workspace_id uuid not null references workspaces(id) on delete cascade,
  date date not null,
  done boolean not null default true,
  primary key (workspace_id, date)
);

create table notes (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references workspaces(id) on delete cascade,
  contact_id uuid references contacts(id) on delete set null,
  body text not null,
  created_at timestamptz not null default now()
);

-- RLS: alleen leden van de workspace.
create function is_member(ws uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from workspace_members m where m.workspace_id = ws and m.user_id = auth.uid())
$$;

alter table workspaces enable row level security;
create policy ws_member on workspaces for all to authenticated using (is_member(id)) with check (is_member(id));

alter table workspace_members enable row level security;
create policy wm_self on workspace_members for select to authenticated using (user_id = auth.uid());

do $$
declare t text;
begin
  foreach t in array array['contacts','deals','touchpoints','projects','payments','subscriptions','fx_rates','goals','routine_checks','notes'] loop
    execute format('alter table %I enable row level security', t);
    execute format('create policy %I on %I for all to authenticated using (is_member(workspace_id)) with check (is_member(workspace_id))', t || '_member', t);
  end loop;
end $$;

grant usage on schema public to authenticated;
grant select, insert, update, delete on all tables in schema public to authenticated;

-- Eerste login: maak een workspace + lidmaatschap aan voor de ingelogde gebruiker.
create function ensure_workspace() returns uuid
language plpgsql security definer set search_path = public as $$
declare ws uuid;
begin
  select workspace_id into ws from workspace_members where user_id = auth.uid() limit 1;
  if ws is null then
    insert into workspaces (name) values ('bookingpage.sr') returning id into ws;
    insert into workspace_members (workspace_id, user_id) values (ws, auth.uid());
  end if;
  return ws;
end $$;
grant execute on function ensure_workspace() to authenticated;
