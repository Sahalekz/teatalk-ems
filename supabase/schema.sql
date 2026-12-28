-- =====================================================================
-- Teatalk Management Performance & Evaluation System
-- Hardened PostgreSQL + Auth + Storage Schema
-- =====================================================================

create extension if not exists "pgcrypto";

-- Dedicated non-exposed schema for privileged helper & trigger functions
create schema if not exists private;
revoke all on schema private from public, anon;
grant usage on schema private to authenticated;

-- 1. PROFILES (read-only for clients; written exclusively by auth trigger)
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text unique not null,
  name text not null,
  role text not null check (role in ('director', 'head')),
  title text not null,
  department text not null,
  access_scope text not null,
  avatar_initials text not null,
  accent_color text not null default '#3D0603',
  created_at timestamptz not null default now()
);

-- Trigger: auto-provision exact Teatalk role on auth user creation
create or replace function private.handle_new_teatalk_user()
returns trigger
language plpgsql
security definer
set search_path = public, private
as $$
begin
  if lower(new.email) = 'director@teatalk.com' then
    insert into public.profiles (id, email, name, role, title, department, access_scope, avatar_initials, accent_color)
    values (new.id, lower(new.email), 'Director', 'director', 'Director / Admin', 'Executive Management', 'Full dashboard, all reports, approvals, scoring, evaluations, meetings', 'DR', '#3D0603')
    on conflict (email) do update set id = excluded.id;
  elsif lower(new.email) = 'jibin@teatalk.com' then
    insert into public.profiles (id, email, name, role, title, department, access_scope, avatar_initials, accent_color)
    values (new.id, lower(new.email), 'Jibin Mathew', 'head', 'GM & Central Kitchen Head', 'GM & Central Kitchen', 'GM & Central Kitchen reports, own tasks (create & update), view team scores', 'JM', '#7A2E1D')
    on conflict (email) do update set id = excluded.id;
  elsif lower(new.email) = 'farhan@teatalk.com' then
    insert into public.profiles (id, email, name, role, title, department, access_scope, avatar_initials, accent_color)
    values (new.id, lower(new.email), 'Farhan Siddique', 'head', 'HR & Total Outlet Operations Head', 'HR & Outlet Operations', 'HR & Operations reports, own tasks (create & update), view team scores', 'FS', '#C47B0A')
    on conflict (email) do update set id = excluded.id;
  elsif lower(new.email) = 'ajmal@teatalk.com' then
    insert into public.profiles (id, email, name, role, title, department, access_scope, avatar_initials, accent_color)
    values (new.id, lower(new.email), 'Ajmal Rasheed', 'head', 'Purchase Manager', 'Purchase & Inventory', 'Purchase & Inventory reports, own tasks (create & update), view team scores', 'AR', '#5C3A21')
    on conflict (email) do update set id = excluded.id;
  else
    -- Reject unauthorized emails from self-registering if signups were ever opened
    raise exception 'Unauthorized account email.';
  end if;
  return new;
end;
$$;
revoke all on function private.handle_new_teatalk_user() from public, anon, authenticated;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function private.handle_new_teatalk_user();

-- Authoritative role helper (lives in non-exposed private schema, checks auth.uid())
create or replace function private.is_director()
returns boolean
language sql
stable
security definer
set search_path = public, private
as $$
  select auth.uid() is not null and exists (
    select 1 from public.profiles
    where id = (select auth.uid()) and role = 'director'
  );
$$;
revoke all on function private.is_director() from public, anon;
grant execute on function private.is_director() to authenticated;

-- 2. MEETINGS (Weekly & Monthly)
create table if not exists public.meetings (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  type text not null check (type in ('weekly', 'monthly')),
  meeting_date date not null,
  period_key text not null,
  attendees text[] not null default '{}',
  agenda text not null default '',
  discussion text not null default '',
  decisions text not null default '',
  next_review_date date,
  created_by text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 3. TASKS (Weekly & Monthly, with carry-forward & approval rule)
create table if not exists public.tasks (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  target text not null default '',
  owner_email text not null,
  cadence text not null check (cadence in ('weekly', 'monthly')),
  period_key text not null,
  assigned_date date not null default current_date,
  due_date date not null,
  priority text not null check (priority in ('High', 'Medium', 'Low')) default 'Medium',
  status text not null check (status in ('Pending', 'Submitted', 'Overdue', 'Achieved')) default 'Pending',
  remarks text not null default '',
  proof_url text,
  proof_name text,
  reviewer_comment text not null default '',
  approved_by text,
  approved_at timestamptz,
  meeting_id uuid references public.meetings(id) on delete set null,
  carried_forward boolean not null default false,
  created_by text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create or replace function private.enforce_task_approval_rule()
returns trigger
language plpgsql
security definer
set search_path = public, private
as $$
declare
  jwt_email text := lower(coalesce((select auth.jwt())->>'email', ''));
begin
  -- Enforce workflow: task must be Submitted before it can be approved as Achieved
  if auth.uid() is not null then
    if tg_op = 'INSERT' and new.status = 'Achieved' then
      raise exception 'Forbidden: Tasks must be Submitted before they can be approved as Achieved.';
    end if;
    if tg_op = 'UPDATE' and new.status = 'Achieved' and old.status is distinct from 'Achieved' then
      if not private.is_director() then
        raise exception 'Forbidden: Only the Director can approve and mark a task as Achieved.';
      end if;
      if old.status is distinct from 'Submitted' then
        raise exception 'Forbidden: Tasks must be in Submitted status before they can be approved.';
      end if;
    end if;
  end if;

  if auth.uid() is not null and not private.is_director() then

    if tg_op = 'INSERT' then
      if lower(new.owner_email) <> jwt_email then
        raise exception 'Forbidden: You can only create tasks assigned to yourself.';
      end if;
      if lower(new.created_by) <> jwt_email then
        raise exception 'Forbidden: Invalid creator identity.';
      end if;
      new.reviewer_comment := '';
      new.approved_by := null;
      new.approved_at := null;
      new.carried_forward := false;
      new.meeting_id := null;
    end if;

    if tg_op = 'UPDATE' then
      if lower(old.owner_email) <> jwt_email then
        raise exception 'Forbidden: You can only update your own tasks.';
      end if;
      if old.status = 'Achieved' then
        raise exception 'Forbidden: Approved tasks are locked and cannot be modified.';
      end if;
      if lower(new.owner_email) <> lower(old.owner_email) then
        raise exception 'Forbidden: You cannot reassign task ownership.';
      end if;
      if lower(new.created_by) <> lower(old.created_by) then
        raise exception 'Forbidden: Creator cannot be changed.';
      end if;
      if new.reviewer_comment is distinct from old.reviewer_comment
         or new.approved_by is distinct from old.approved_by
         or new.approved_at is distinct from old.approved_at
         or new.carried_forward is distinct from old.carried_forward then
        raise exception 'Forbidden: Only the Director can modify review or approval fields.';
      end if;
      if lower(old.created_by) <> jwt_email then
        if new.title is distinct from old.title
           or new.target is distinct from old.target
           or new.cadence is distinct from old.cadence
           or new.period_key is distinct from old.period_key
           or new.assigned_date is distinct from old.assigned_date
           or new.due_date is distinct from old.due_date
           or new.priority is distinct from old.priority
           or new.meeting_id is distinct from old.meeting_id then
          raise exception 'Forbidden: Only the Director can edit assigned task definitions.';
        end if;
      end if;
    end if;
  end if;

  if new.proof_url is not null and new.proof_url <> '' then
    if not (
      new.proof_url ~* '^https?://'
      or new.proof_url ~* '^data:image/'
      or new.proof_url ~* '^data:application/pdf'
    ) then
      raise exception 'Invalid attachment URL protocol.';
    end if;
  end if;

  new.updated_at := now();
  return new;
end;
$$;
revoke all on function private.enforce_task_approval_rule() from public, anon, authenticated;

drop trigger if exists trg_enforce_task_approval on public.tasks;
create trigger trg_enforce_task_approval
  before insert or update on public.tasks
  for each row execute function private.enforce_task_approval_rule();

-- 4. DEPARTMENT REPORTS
create table if not exists public.reports (
  id uuid primary key default gen_random_uuid(),
  owner_email text not null,
  department text not null,
  cadence text not null check (cadence in ('weekly', 'monthly')),
  period_key text not null,
  title text not null,
  items jsonb not null default '[]'::jsonb,
  summary text not null default '',
  proof_url text,
  proof_name text,
  status text not null check (status in ('Draft', 'Submitted', 'Reviewed')) default 'Submitted',
  reviewer_comment text not null default '',
  submitted_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create or replace function private.enforce_report_review_rule()
returns trigger
language plpgsql
security definer
set search_path = public, private
as $$
declare
  jwt_email text := lower(coalesce((select auth.jwt())->>'email', ''));
begin
  if auth.uid() is not null and not private.is_director() then
    if tg_op = 'INSERT' then
      if lower(new.owner_email) <> jwt_email then
        raise exception 'Forbidden: You can only submit reports under your own account.';
      end if;
      if new.status = 'Reviewed' then
        raise exception 'Forbidden: Only the Director can mark a report as Reviewed.';
      end if;
      new.reviewer_comment := '';
    end if;

    if tg_op = 'UPDATE' then
      if lower(old.owner_email) <> jwt_email then
        raise exception 'Forbidden: You can only edit your own reports.';
      end if;
      if old.status = 'Reviewed' then
        raise exception 'Forbidden: Reviewed reports are locked and cannot be modified.';
      end if;
      if lower(new.owner_email) <> lower(old.owner_email) then
        raise exception 'Forbidden: Report owner cannot be changed.';
      end if;
      if new.status = 'Reviewed' then
        raise exception 'Forbidden: Only the Director can mark a report as Reviewed.';
      end if;
      if new.reviewer_comment is distinct from old.reviewer_comment then
        raise exception 'Forbidden: Only the Director can edit reviewer comments.';
      end if;
    end if;
  end if;

  if new.proof_url is not null and new.proof_url <> '' then
    if not (
      new.proof_url ~* '^https?://'
      or new.proof_url ~* '^data:image/'
      or new.proof_url ~* '^data:application/pdf'
    ) then
      raise exception 'Invalid attachment URL protocol.';
    end if;
  end if;

  new.updated_at := now();
  return new;
end;
$$;
revoke all on function private.enforce_report_review_rule() from public, anon, authenticated;

drop trigger if exists trg_enforce_report_review on public.reports;
create trigger trg_enforce_report_review
  before insert or update on public.reports
  for each row execute function private.enforce_report_review_rule();

-- 5. PERFORMANCE EVALUATIONS (100-Mark Framework)
create table if not exists public.evaluations (
  id uuid primary key default gen_random_uuid(),
  subject_email text not null,
  evaluator_email text not null,
  meeting_id uuid references public.meetings(id) on delete set null,
  cadence text not null check (cadence in ('weekly', 'monthly')),
  period_key text not null,
  task_score numeric(5,2) not null default 0 check (task_score >= 0 and task_score <= 40),
  kpi_score numeric(5,2) not null default 0 check (kpi_score >= 0 and kpi_score <= 30),
  report_score numeric(5,2) not null default 0 check (report_score >= 0 and report_score <= 15),
  followup_score numeric(5,2) not null default 0 check (followup_score >= 0 and followup_score <= 15),
  total_score numeric(5,2) not null default 0,
  grade text not null,
  comments text not null default '',
  corrective_actions text not null default '',
  next_targets text not null default '',
  auto_stats jsonb not null default '{}'::jsonb,
  status text not null check (status in ('Draft', 'Finalized')) default 'Finalized',
  updated_at timestamptz not null default now(),
  unique (subject_email, cadence, period_key)
);

-- 6. AUDIT LOGS (Append-only)
create table if not exists public.audit_logs (
  id uuid primary key default gen_random_uuid(),
  actor_email text not null,
  actor_name text not null,
  action text not null,
  entity_type text not null,
  entity_id text,
  details text not null default '',
  created_at timestamptz not null default now()
);

-- =====================================================================
-- INDEXES (including foreign key indexes for optimal planner perf)
-- =====================================================================
create index if not exists idx_tasks_period on public.tasks (cadence, period_key);
create index if not exists idx_tasks_owner on public.tasks (owner_email);
create index if not exists idx_tasks_meeting_id on public.tasks (meeting_id);
create index if not exists idx_reports_period on public.reports (cadence, period_key, owner_email);
create index if not exists idx_evaluations_period on public.evaluations (cadence, period_key, subject_email);
create index if not exists idx_evaluations_meeting_id on public.evaluations (meeting_id);
create index if not exists idx_meetings_date on public.meetings (meeting_date desc);
create index if not exists idx_audit_created_at on public.audit_logs (created_at desc);

-- =====================================================================
-- LEAST-PRIVILEGE GRANTS (zero anon access!)
-- =====================================================================
revoke all on public.profiles, public.meetings, public.tasks, public.reports, public.evaluations, public.audit_logs from anon;
grant select on public.profiles to authenticated;
grant select, insert, update, delete on public.meetings, public.tasks, public.reports, public.evaluations to authenticated;
grant select, insert on public.audit_logs to authenticated;

-- =====================================================================
-- ROW-LEVEL SECURITY
-- =====================================================================
alter table public.profiles enable row level security;
alter table public.meetings enable row level security;
alter table public.tasks enable row level security;
alter table public.reports enable row level security;
alter table public.evaluations enable row level security;
alter table public.audit_logs enable row level security;

-- Authenticated read access (transparent team performance viewing)
drop policy if exists "profiles_select_all" on public.profiles;
create policy "profiles_select_all" on public.profiles for select to authenticated using ((select auth.uid()) is not null);

drop policy if exists "meetings_select_all" on public.meetings;
create policy "meetings_select_all" on public.meetings for select to authenticated using ((select auth.uid()) is not null);

drop policy if exists "tasks_select_all" on public.tasks;
create policy "tasks_select_all" on public.tasks for select to authenticated using ((select auth.uid()) is not null);

drop policy if exists "reports_select_all" on public.reports;
create policy "reports_select_all" on public.reports for select to authenticated using ((select auth.uid()) is not null);

drop policy if exists "evaluations_select_all" on public.evaluations;
create policy "evaluations_select_all" on public.evaluations for select to authenticated using ((select auth.uid()) is not null);

drop policy if exists "audit_select_all" on public.audit_logs;
create policy "audit_select_all" on public.audit_logs for select to authenticated using ((select auth.uid()) is not null);

-- Director full write access (split per command to avoid overlapping permissive SELECT policies)
drop policy if exists "meetings_director_insert" on public.meetings;
create policy "meetings_director_insert" on public.meetings for insert to authenticated with check (private.is_director());
drop policy if exists "meetings_director_update" on public.meetings;
create policy "meetings_director_update" on public.meetings for update to authenticated using (private.is_director()) with check (private.is_director());
drop policy if exists "meetings_director_delete" on public.meetings;
create policy "meetings_director_delete" on public.meetings for delete to authenticated using (private.is_director());

drop policy if exists "evaluations_director_insert" on public.evaluations;
create policy "evaluations_director_insert" on public.evaluations for insert to authenticated with check (private.is_director());
drop policy if exists "evaluations_director_update" on public.evaluations;
create policy "evaluations_director_update" on public.evaluations for update to authenticated using (private.is_director()) with check (private.is_director());
drop policy if exists "evaluations_director_delete" on public.evaluations;
create policy "evaluations_director_delete" on public.evaluations for delete to authenticated using (private.is_director());

-- Tasks write policies (Director full; Head own-only & never Achieved)
drop policy if exists "tasks_write_insert" on public.tasks;
create policy "tasks_write_insert" on public.tasks
  for insert to authenticated
  with check (
    private.is_director()
    or (
      lower(owner_email) = lower((select auth.jwt())->>'email')
      and lower(created_by) = lower((select auth.jwt())->>'email')
      and status <> 'Achieved'
    )
  );

drop policy if exists "tasks_write_update" on public.tasks;
create policy "tasks_write_update" on public.tasks
  for update to authenticated
  using (
    private.is_director()
    or lower(owner_email) = lower((select auth.jwt())->>'email')
  )
  with check (
    private.is_director()
    or (
      lower(owner_email) = lower((select auth.jwt())->>'email')
      and status <> 'Achieved'
    )
  );

drop policy if exists "tasks_director_delete" on public.tasks;
drop policy if exists "tasks_write_delete" on public.tasks;
create policy "tasks_write_delete" on public.tasks
  for delete to authenticated
  using (
    private.is_director()
    or (
      lower(created_by) = lower((select auth.jwt())->>'email')
      and status <> 'Achieved'
    )
  );

-- Reports write policies (Director full; Head own-only & never Reviewed)
drop policy if exists "reports_write_insert" on public.reports;
create policy "reports_write_insert" on public.reports
  for insert to authenticated
  with check (
    private.is_director()
    or (
      lower(owner_email) = lower((select auth.jwt())->>'email')
      and status <> 'Reviewed'
    )
  );

drop policy if exists "reports_write_update" on public.reports;
create policy "reports_write_update" on public.reports
  for update to authenticated
  using (
    private.is_director()
    or lower(owner_email) = lower((select auth.jwt())->>'email')
  )
  with check (
    private.is_director()
    or (
      lower(owner_email) = lower((select auth.jwt())->>'email')
      and status <> 'Reviewed'
    )
  );

drop policy if exists "reports_director_delete" on public.reports;
create policy "reports_director_delete" on public.reports for delete to authenticated using (private.is_director());

-- Audit logs: append-only & bound to authenticated user's JWT email
drop policy if exists "audit_insert_auth" on public.audit_logs;
create policy "audit_insert_auth" on public.audit_logs
  for insert to authenticated
  with check (lower(actor_email) = lower((select auth.jwt())->>'email'));

-- =====================================================================
-- PRIVATE STORAGE BUCKET FOR PROOF ATTACHMENTS
-- =====================================================================
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('task-proofs', 'task-proofs', false, 1572864, array['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'application/pdf'])
on conflict (id) do update
  set public = false,
      file_size_limit = 1572864,
      allowed_mime_types = array['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'application/pdf'];

drop policy if exists "proofs_read_auth" on storage.objects;
create policy "proofs_read_auth" on storage.objects
  for select to authenticated
  using (bucket_id = 'task-proofs' and (select auth.uid()) is not null);

drop policy if exists "proofs_upload_auth" on storage.objects;
create policy "proofs_upload_auth" on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'task-proofs'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );
