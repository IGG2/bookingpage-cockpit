create type task_workstream as enum ('klantwerk','demos','platform','sales','marketing','beheer');
create type task_status as enum ('te_doen','bezig','wacht_op_feedback','geblokkeerd','afgerond');
create type task_priority as enum ('hoog','normaal','laag');

alter table projects add constraint projects_workspace_id_id_key unique (workspace_id, id);

create table tasks (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references workspaces(id) on delete cascade,
  project_id uuid,
  title text not null check (char_length(btrim(title)) between 1 and 160),
  workstream task_workstream not null,
  status task_status not null default 'te_doen',
  priority task_priority not null default 'normaal',
  due_date date,
  next_step text check (char_length(next_step) <= 500),
  source_url text check (char_length(source_url) <= 2000 and source_url ~* '^https?://[^[:space:]]+$'),
  import_key text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (workspace_id, import_key),
  foreign key (workspace_id, project_id) references projects(workspace_id, id) on delete set null (project_id)
);

create index tasks_workspace_id_id_idx on tasks (workspace_id, id);
create index tasks_project_id_idx on tasks (workspace_id, project_id) where project_id is not null;

create function touch_task_updated_at() returns trigger language plpgsql set search_path = '' as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

create trigger tasks_updated_at before update on tasks for each row execute function touch_task_updated_at();

alter table tasks enable row level security;
create policy tasks_member on tasks for all to authenticated
  using (is_member(workspace_id)) with check (is_member(workspace_id));
grant select, insert, update on tasks to authenticated;
