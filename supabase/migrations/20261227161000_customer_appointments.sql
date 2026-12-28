alter table public.contacts add constraint contacts_workspace_id_id_key unique (workspace_id, id);

create table public.customer_appointments (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null,
  contact_id uuid not null,
  title text not null check (char_length(btrim(title)) between 2 and 120),
  scheduled_on date not null,
  scheduled_time time without time zone check (scheduled_time < '24:00' and extract(second from scheduled_time) = 0),
  status text not null default 'gepland' check (status in ('gepland', 'afgerond', 'geannuleerd')),
  note text check (char_length(note) <= 500),
  created_at timestamptz not null default now(),
  foreign key (workspace_id, contact_id) references public.contacts (workspace_id, id) on delete cascade
);

create index customer_appointments_contact_idx on public.customer_appointments (workspace_id, contact_id, id);
-- Betaalregels kunnen van een deal of rechtstreeks van een project zijn.
create index if not exists payments_workspace_deal_idx on public.payments (workspace_id, deal_id) where deal_id is not null;
create index if not exists payments_workspace_project_idx on public.payments (workspace_id, project_id) where project_id is not null;

alter table public.customer_appointments enable row level security;
revoke all on public.customer_appointments from public, anon, authenticated;
grant select, insert on public.customer_appointments to authenticated;
grant update (status) on public.customer_appointments to authenticated;
create policy customer_appointments_member on public.customer_appointments
  for all to authenticated using (public.is_member(workspace_id)) with check (public.is_member(workspace_id));
