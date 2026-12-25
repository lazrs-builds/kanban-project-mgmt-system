-- =============================================================================
-- 001_initial_schema.sql
-- Group Project & Deadline Tracker — Initial Schema & Row Level Security (RLS)
-- =============================================================================

create extension if not exists "pgcrypto";

-- -----------------------------------------------------------------------------
-- 1. Enums (idempotent)
-- -----------------------------------------------------------------------------
do $$ begin
  create type public.user_role as enum ('admin', 'manager', 'member');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.task_status as enum ('todo', 'in_progress', 'review', 'done');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.task_priority as enum ('low', 'medium', 'high', 'urgent');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.announcement_type as enum ('approaching', 'overdue');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.document_type as enum ('file', 'link');
exception when duplicate_object then null; end $$;

-- -----------------------------------------------------------------------------
-- 2. Tables
-- -----------------------------------------------------------------------------
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text not null unique,
  full_name text not null default '',
  role public.user_role not null default 'member',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.groups (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  description text not null default '',
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.group_members (
  group_id uuid not null references public.groups(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  added_at timestamptz not null default now(),
  primary key (group_id, user_id)
);

create table if not exists public.projects (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  description text not null default '',
  group_id uuid references public.groups(id) on delete set null,
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.tasks (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects(id) on delete cascade,
  title text not null,
  description text not null default '',
  status public.task_status not null default 'todo',
  priority public.task_priority not null default 'medium',
  position integer not null default 0,
  assignee_id uuid references public.profiles(id) on delete set null,
  due_date timestamptz,
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.announcements (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects(id) on delete cascade,
  task_id uuid references public.tasks(id) on delete cascade,
  type public.announcement_type not null,
  message text not null,
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists public.documents (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects(id) on delete cascade,
  task_id uuid references public.tasks(id) on delete set null,
  title text not null,
  doc_type public.document_type not null,
  storage_path text,
  mime_type text,
  file_size bigint,
  external_url text,
  uploaded_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  constraint documents_payload_check check (
    (doc_type = 'file' and storage_path is not null) or
    (doc_type = 'link' and external_url is not null)
  )
);

-- -----------------------------------------------------------------------------
-- 3. Indexes
-- -----------------------------------------------------------------------------
create index if not exists idx_group_members_user_id on public.group_members(user_id);
create index if not exists idx_projects_group_id on public.projects(group_id);
create index if not exists idx_tasks_project_id on public.tasks(project_id);
create index if not exists idx_tasks_assignee_id on public.tasks(assignee_id);
create index if not exists idx_tasks_status on public.tasks(status);
create index if not exists idx_tasks_due_date on public.tasks(due_date);
create index if not exists idx_announcements_project_active on public.announcements(project_id, is_active);
create unique index if not exists idx_announcements_unique_active_task
  on public.announcements(task_id, type)
  where task_id is not null and is_active = true;
create index if not exists idx_documents_project_id on public.documents(project_id);
create index if not exists idx_documents_task_id on public.documents(task_id);

-- -----------------------------------------------------------------------------
-- 4. Triggers (updated_at & auto profile creation)
-- -----------------------------------------------------------------------------
create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists trg_profiles_updated_at on public.profiles;
create trigger trg_profiles_updated_at
  before update on public.profiles
  for each row execute function public.set_updated_at();

drop trigger if exists trg_groups_updated_at on public.groups;
create trigger trg_groups_updated_at
  before update on public.groups
  for each row execute function public.set_updated_at();

drop trigger if exists trg_projects_updated_at on public.projects;
create trigger trg_projects_updated_at
  before update on public.projects
  for each row execute function public.set_updated_at();

drop trigger if exists trg_tasks_updated_at on public.tasks;
create trigger trg_tasks_updated_at
  before update on public.tasks
  for each row execute function public.set_updated_at();

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, email, full_name, role)
  values (
    new.id,
    new.email,
    coalesce(new.raw_user_meta_data ->> 'full_name', ''),
    'member'
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- -----------------------------------------------------------------------------
-- 5. RLS Helper Functions (SECURITY DEFINER avoids policy recursion)
-- -----------------------------------------------------------------------------
create or replace function public.current_user_role()
returns public.user_role
language sql
stable
security definer
set search_path = public
as $$
  select role from public.profiles where id = auth.uid();
$$;

create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.profiles
    where id = auth.uid() and role = 'admin'
  );
$$;

create or replace function public.is_admin_or_manager()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.profiles
    where id = auth.uid() and role in ('admin', 'manager')
  );
$$;

create or replace function public.is_group_member(target_group_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.group_members
    where group_id = target_group_id and user_id = auth.uid()
  );
$$;

create or replace function public.can_access_project(target_project_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select
    public.is_admin()
    or exists (
      select 1
      from public.projects p
      join public.group_members gm on gm.group_id = p.group_id
      where p.id = target_project_id and gm.user_id = auth.uid()
    );
$$;

-- -----------------------------------------------------------------------------
-- 6. Enable Row Level Security (RLS) on all tables
-- -----------------------------------------------------------------------------
alter table public.profiles enable row level security;
alter table public.groups enable row level security;
alter table public.group_members enable row level security;
alter table public.projects enable row level security;
alter table public.tasks enable row level security;
alter table public.announcements enable row level security;
alter table public.documents enable row level security;

-- PROFILES
drop policy if exists "profiles_select_authenticated" on public.profiles;
create policy "profiles_select_authenticated"
  on public.profiles for select
  to authenticated
  using (true);

drop policy if exists "profiles_update_own" on public.profiles;
create policy "profiles_update_own"
  on public.profiles for update
  to authenticated
  using (id = auth.uid())
  with check (id = auth.uid() and role = public.current_user_role());

drop policy if exists "profiles_admin_all" on public.profiles;
create policy "profiles_admin_all"
  on public.profiles for all
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- GROUPS
drop policy if exists "groups_select_member_or_admin" on public.groups;
create policy "groups_select_member_or_admin"
  on public.groups for select
  to authenticated
  using (public.is_admin() or public.is_group_member(id));

drop policy if exists "groups_admin_all" on public.groups;
create policy "groups_admin_all"
  on public.groups for all
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- GROUP MEMBERS
drop policy if exists "group_members_select_member_or_admin" on public.group_members;
create policy "group_members_select_member_or_admin"
  on public.group_members for select
  to authenticated
  using (public.is_admin() or public.is_group_member(group_id));

drop policy if exists "group_members_admin_all" on public.group_members;
create policy "group_members_admin_all"
  on public.group_members for all
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- PROJECTS
drop policy if exists "projects_select_access" on public.projects;
create policy "projects_select_access"
  on public.projects for select
  to authenticated
  using (public.can_access_project(id));

drop policy if exists "projects_admin_all" on public.projects;
create policy "projects_admin_all"
  on public.projects for all
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- TASKS
drop policy if exists "tasks_select_access" on public.tasks;
create policy "tasks_select_access"
  on public.tasks for select
  to authenticated
  using (public.can_access_project(project_id));

drop policy if exists "tasks_insert_access" on public.tasks;
create policy "tasks_insert_access"
  on public.tasks for insert
  to authenticated
  with check (public.can_access_project(project_id));

drop policy if exists "tasks_update_access" on public.tasks;
create policy "tasks_update_access"
  on public.tasks for update
  to authenticated
  using (public.can_access_project(project_id))
  with check (public.can_access_project(project_id));

drop policy if exists "tasks_delete_access" on public.tasks;
create policy "tasks_delete_access"
  on public.tasks for delete
  to authenticated
  using (
    public.is_admin()
    or (public.is_admin_or_manager() and public.can_access_project(project_id))
    or created_by = auth.uid()
  );

-- ANNOUNCEMENTS
drop policy if exists "announcements_select_access" on public.announcements;
create policy "announcements_select_access"
  on public.announcements for select
  to authenticated
  using (public.can_access_project(project_id));

drop policy if exists "announcements_admin_all" on public.announcements;
create policy "announcements_admin_all"
  on public.announcements for all
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- DOCUMENTS
drop policy if exists "documents_select_access" on public.documents;
create policy "documents_select_access"
  on public.documents for select
  to authenticated
  using (public.can_access_project(project_id));

drop policy if exists "documents_insert_access" on public.documents;
create policy "documents_insert_access"
  on public.documents for insert
  to authenticated
  with check (public.can_access_project(project_id));

drop policy if exists "documents_delete_access" on public.documents;
create policy "documents_delete_access"
  on public.documents for delete
  to authenticated
  using (
    public.is_admin()
    or (public.is_admin_or_manager() and public.can_access_project(project_id))
    or uploaded_by = auth.uid()
  );

-- -----------------------------------------------------------------------------
-- 7. Realtime publication (tasks & announcements)
-- -----------------------------------------------------------------------------
do $$
begin
  alter publication supabase_realtime add table public.tasks;
exception when duplicate_object then null; end $$;

do $$
begin
  alter publication supabase_realtime add table public.announcements;
exception when duplicate_object then null; end $$;
-- -----------------------------------------------------------------------------
-- 8. Table privileges for authenticated role (RLS enforces row-level access)
-- -----------------------------------------------------------------------------
grant usage on schema public to authenticated;
grant select, insert, update, delete on all tables in schema public to authenticated;
grant usage, select on all sequences in schema public to authenticated;
alter default privileges in schema public grant select, insert, update, delete on tables to authenticated;