alter table public.projects
  add column build_brief text check (char_length(build_brief) <= 2400),
  add column build_session_url text check (char_length(build_session_url) <= 800),
  add column build_pr_url text check (char_length(build_pr_url) <= 800),
  add column build_preview_url text check (char_length(build_preview_url) <= 800),
  add column build_evidence text check (char_length(build_evidence) <= 2400);

create function public.ensure_deal_project(p_workspace uuid, p_deal uuid, p_type public.service_type default null)
returns uuid language plpgsql security invoker set search_path = '' as $$
declare
  deal_row public.deals;
  project_id uuid;
  project_name text;
begin
  if not public.is_member(p_workspace) then
    raise exception 'Project is niet beschikbaar in deze werkruimte' using errcode = '42501';
  end if;

  -- This lock also serializes competing uses of the won-deal and manual paths.
  select * into deal_row from public.deals
  where workspace_id = p_workspace and id = p_deal for update;
  if not found or deal_row.stage = 'verloren' then
    raise exception 'Deal is niet beschikbaar voor uitvoering';
  end if;

  select id into project_id from public.projects
  where workspace_id = p_workspace and deal_id = p_deal
  order by created_at, id limit 1;
  if found then
    return project_id;
  end if;

  select name into project_name from public.contacts
  where workspace_id = p_workspace and id = deal_row.contact_id;
  insert into public.projects (workspace_id, deal_id, name, type, stage)
  values (p_workspace, p_deal, coalesce(project_name, 'Nieuw project'), coalesce(p_type, deal_row.service), 'intake')
  returning id into project_id;
  return project_id;
end;
$$;
revoke all on function public.ensure_deal_project(uuid, uuid, public.service_type) from public, anon, authenticated, service_role;
grant execute on function public.ensure_deal_project(uuid, uuid, public.service_type) to authenticated;

create table public.daily_sales_goals (
  workspace_id uuid primary key references public.workspaces(id) on delete cascade,
  pitch_min integer not null default 5 check (pitch_min between 1 and 10),
  pitch_max integer not null default 10 check (pitch_max between 1 and 10),
  followups integer not null default 5 check (followups between 1 and 100),
  warm_leads integer not null default 3 check (warm_leads between 1 and 100),
  reminder_days integer not null default 2 check (reminder_days between 1 and 30),
  check (pitch_min <= pitch_max)
);
alter table public.daily_sales_goals enable row level security;
revoke all on public.daily_sales_goals from public, anon, authenticated, service_role;
grant select, insert on public.daily_sales_goals to authenticated;
grant update (workspace_id, pitch_min, pitch_max, followups, warm_leads, reminder_days) on public.daily_sales_goals to authenticated;
create policy goals_read on public.daily_sales_goals for select to authenticated
  using (public.is_member(workspace_id));
create policy goals_insert on public.daily_sales_goals for insert to authenticated
  with check (public.is_member(workspace_id));
create policy goals_update on public.daily_sales_goals for update to authenticated
  using (public.is_member(workspace_id)) with check (public.is_member(workspace_id));
create function private.daily_sales_goals_fixed_workspace()
returns trigger language plpgsql set search_path = '' as $$
begin
  if new.workspace_id is distinct from old.workspace_id then
    raise exception 'workspace_id is immutable';
  end if;
  return new;
end;
$$;
create trigger daily_sales_goals_fixed_workspace before update on public.daily_sales_goals
for each row execute function private.daily_sales_goals_fixed_workspace();
