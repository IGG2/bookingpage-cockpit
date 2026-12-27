alter table public.tasks add constraint tasks_workspace_id_id_key unique (workspace_id, id);

create table public.project_ai_runs (
  id uuid primary key,
  workspace_id uuid not null,
  task_id uuid not null,
  project_id uuid not null,
  phase public.project_stage not null,
  provider text not null check (provider in ('openai', 'claude')),
  brief text not null check (char_length(btrim(brief)) between 20 and 4000),
  status text not null check (status in ('running', 'review', 'failed', 'approved', 'revision')),
  result text check (char_length(result) <= 12000),
  error text check (char_length(error) <= 300),
  requested_by uuid references auth.users(id) on delete set null,
  reviewed_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  finished_at timestamptz,
  reviewed_at timestamptz,
  foreign key (workspace_id, task_id) references public.tasks(workspace_id, id) on delete cascade,
  foreign key (workspace_id, project_id) references public.projects(workspace_id, id) on delete cascade
);

alter table public.project_ai_runs enable row level security;
revoke all on public.project_ai_runs from public, anon, authenticated;
grant select on public.project_ai_runs to authenticated;
create policy project_ai_run_read on public.project_ai_runs for select to authenticated using (public.is_member(workspace_id));

create index project_ai_runs_task_recent on public.project_ai_runs (workspace_id, task_id, created_at desc);
create unique index project_ai_runs_active on public.project_ai_runs (workspace_id, task_id)
  where status in ('running', 'review');

-- De server verifieert de sessie. De RPC controleert zelf ook het lidmaatschap en haalt de projectfase uit de taak.
create function public.start_project_ai_run(p_workspace uuid, p_user uuid, p_task uuid, p_run uuid, p_provider text, p_brief text)
returns public.project_ai_runs
language plpgsql security definer set search_path = '' as $$
declare
  run public.project_ai_runs;
  project uuid;
  phase public.project_stage;
begin
  if not exists (select 1 from public.workspace_members m where m.workspace_id = p_workspace and m.user_id = p_user) then
    raise exception 'Geen toegang' using errcode = '42501';
  end if;
  select t.project_id, p.stage into project, phase
  from public.tasks t join public.projects p on p.id = t.project_id and p.workspace_id = t.workspace_id
  where t.id = p_task and t.workspace_id = p_workspace and t.status <> 'afgerond'
  for update of t;
  if not found then raise exception 'Geen open projectopdracht' using errcode = '22023'; end if;

  update public.project_ai_runs set status = 'failed', finished_at = now(),
      error = 'De uitvoering is verlopen. Controleer de opdracht en start zo nodig opnieuw.'
  where workspace_id = p_workspace and task_id = p_task and status = 'running' and created_at < now() - interval '2 minutes';

  insert into public.project_ai_runs (id, workspace_id, task_id, project_id, phase, provider, brief, status, requested_by)
  values (p_run, p_workspace, p_task, project, phase, p_provider, p_brief, 'running', p_user)
  on conflict do nothing returning * into run;
  return run;
end;
$$;

create function public.finish_project_ai_run(p_workspace uuid, p_task uuid, p_run uuid, p_result text, p_error text)
returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  if (p_result is null) = (p_error is null) then raise exception 'Ongeldige uitkomst' using errcode = '22023'; end if;
  update public.project_ai_runs
  set status = case when p_result is not null then 'review' else 'failed' end,
      result = p_result, error = p_error, finished_at = now()
  where workspace_id = p_workspace and task_id = p_task and id = p_run and status = 'running';
  return found;
end;
$$;

create function public.review_project_ai_run(p_workspace uuid, p_task uuid, p_run uuid, p_approve boolean)
returns boolean
language plpgsql security definer set search_path = '' as $$
declare
  run public.project_ai_runs;
  reviewer uuid := auth.uid();
begin
  if not public.is_member(p_workspace) then raise exception 'Geen toegang' using errcode = '42501'; end if;
  -- Zelfde lockvolgorde als bij starten, zodat gelijktijdige acties elkaar veilig afwachten.
  perform 1 from public.tasks where id = p_task and workspace_id = p_workspace for update;
  select * into run from public.project_ai_runs
  where workspace_id = p_workspace and task_id = p_task and id = p_run and status = 'review'
  for update;
  if not found then return false; end if;
  if p_approve then
    update public.tasks set status = 'afgerond'
    where id = run.task_id and workspace_id = p_workspace and project_id = run.project_id and status <> 'afgerond'
      and exists (select 1 from public.projects where id = run.project_id and workspace_id = p_workspace and stage = run.phase);
    if not found then return false; end if;
  end if;
  update public.project_ai_runs
  set status = case when p_approve then 'approved' else 'revision' end, reviewed_at = now(), reviewed_by = reviewer
  where id = run.id;
  return true;
end;
$$;

revoke execute on function public.start_project_ai_run(uuid, uuid, uuid, uuid, text, text) from public, anon, authenticated;
revoke execute on function public.finish_project_ai_run(uuid, uuid, uuid, text, text) from public, anon, authenticated;
revoke execute on function public.review_project_ai_run(uuid, uuid, uuid, boolean) from public, anon;
grant execute on function public.start_project_ai_run(uuid, uuid, uuid, uuid, text, text) to service_role;
grant execute on function public.finish_project_ai_run(uuid, uuid, uuid, text, text) to service_role;
grant execute on function public.review_project_ai_run(uuid, uuid, uuid, boolean) to authenticated;

create function public.project_ai_statuses(p_workspace uuid)
returns jsonb language sql stable set search_path = '' as $$
  select coalesce(jsonb_object_agg(task_id, status), '{}'::jsonb)
  from (
    select distinct on (task_id) task_id,
      case when status = 'running' and created_at < now() - interval '2 minutes' then 'failed' else status end as status
    from public.project_ai_runs
    where workspace_id = p_workspace and public.is_member(p_workspace)
    order by task_id, created_at desc, id desc
  ) latest
$$;

revoke execute on function public.project_ai_statuses(uuid) from public, anon;
grant execute on function public.project_ai_statuses(uuid) to authenticated;
