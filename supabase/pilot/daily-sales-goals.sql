-- ISOLATED PILOT ONLY. Generate a versioned migration with Supabase CLI after approval.
-- Existing Cockpit workspace model: all authenticated members can edit shared targets.
create table public.daily_sales_goals (
  workspace_id uuid primary key references public.workspaces(id) on delete cascade,
  pitch_min integer not null default 5 check (pitch_min between 1 and 10),
  pitch_max integer not null default 10 check (pitch_max between 1 and 10),
  followups integer not null default 5 check (followups between 1 and 100),
  warm_leads integer not null default 3 check (warm_leads between 1 and 100),
  check (pitch_min <= pitch_max)
);
alter table public.daily_sales_goals enable row level security;
revoke all on public.daily_sales_goals from public, anon, authenticated, service_role;
grant select, insert on public.daily_sales_goals to authenticated;
grant update (pitch_min, pitch_max, followups, warm_leads) on public.daily_sales_goals to authenticated;
-- PostgREST upsert returns workspace_id in its update list, so permit same-key updates.
grant update (workspace_id) on public.daily_sales_goals to authenticated;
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
end $$;
create trigger daily_sales_goals_fixed_workspace before update on public.daily_sales_goals
for each row execute function private.daily_sales_goals_fixed_workspace();
