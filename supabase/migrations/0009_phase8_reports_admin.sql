-- =============================================================================
-- HireWise — Phase 8: reports & admin management
--
-- Run after 0001–0008 (Supabase → SQL editor → paste → Run). Safe to re-run.
-- Adds only what does not exist yet; no existing table, trigger, status or
-- e-mail event is changed.
--
--   1. audit_logs       — append-only record of HR actions that had no history
--                         before (jobs, user accounts, settings, report exports).
--                         Written only by the Next.js server (service_role).
--   2. app_settings     — one row of organisation settings (name, contact
--                         e-mail, default AI pass threshold for new jobs).
--   3. hr_activity_log  — read-only view combining audit_logs with the history
--                         HireWise already records (application_status_history,
--                         interview_history). Nothing is copied or back-filled.
--   4. RLS: HR may read audit_logs/app_settings; nobody may write them through
--      the API (no insert/update/delete grants). Candidates see nothing.
-- =============================================================================

begin;

-- -----------------------------------------------------------------------------
-- 1. AUDIT LOG
-- -----------------------------------------------------------------------------
create table if not exists audit_logs (
  id           bigint generated always as identity primary key,
  actor_id     uuid references profiles (id) on delete set null,
  actor_name   text not null check (length(actor_name) <= 160),   -- snapshot, survives account removal
  category     text not null check (category in ('jobs', 'users', 'settings', 'reports')),
  action       text not null check (action ~ '^[a-z_]{2,60}$'),
  entity_type  text not null check (entity_type ~ '^[a-z_]{2,40}$'),
  entity_id    text check (entity_id is null or length(entity_id) <= 80),
  -- Short, non-sensitive context only (titles, old/new values of simple fields).
  -- Never passwords, tokens, e-mail bodies, notes or resume contents.
  metadata     jsonb not null default '{}'::jsonb check (jsonb_typeof(metadata) = 'object' and pg_column_size(metadata) <= 4000),
  created_at   timestamptz not null default now()
);
create index if not exists idx_audit_logs_created on audit_logs (created_at desc);
create index if not exists idx_audit_logs_entity  on audit_logs (entity_type, entity_id);

-- Append-only (trg_record_immutable() comes from 0006).
drop trigger if exists audit_logs_immutable on audit_logs;
create trigger audit_logs_immutable before update or delete on audit_logs
  for each row execute function trg_record_immutable();

alter table audit_logs enable row level security;
drop policy if exists "hr read audit logs" on audit_logs;
create policy "hr read audit logs" on audit_logs for select to authenticated using (is_hr());
revoke all on audit_logs from anon, authenticated;
grant select on audit_logs to authenticated;
grant select, insert on audit_logs to service_role;


-- -----------------------------------------------------------------------------
-- 2. ORGANISATION SETTINGS (single row)
-- -----------------------------------------------------------------------------
create table if not exists app_settings (
  id                          boolean primary key default true check (id),
  organization_name           text not null default 'HireWise' check (length(btrim(organization_name)) between 1 and 120),
  contact_email               text check (contact_email is null or (contact_email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' and length(contact_email) <= 254)),
  default_min_passing_score   integer not null default 70 check (default_min_passing_score between 0 and 100),
  updated_by                  uuid references profiles (id) on delete set null,
  updated_at                  timestamptz not null default now()
);
insert into app_settings (id) values (true) on conflict (id) do nothing;

alter table app_settings enable row level security;
drop policy if exists "hr read settings" on app_settings;
create policy "hr read settings" on app_settings for select to authenticated using (is_hr());
revoke all on app_settings from anon, authenticated;
grant select on app_settings to authenticated;
grant select, insert, update on app_settings to service_role;


-- -----------------------------------------------------------------------------
-- 3. ACTIVITY VIEW (audit_logs + existing history; read by the server only)
-- -----------------------------------------------------------------------------
drop view if exists hr_activity_log;
create view hr_activity_log
with (security_invoker = true) as
select
  'audit:' || a.id                        as activity_key,
  a.created_at                            as occurred_at,
  a.actor_id,
  a.actor_name,
  a.category,
  a.action,
  a.entity_type,
  a.entity_id,
  a.metadata                              as details
from audit_logs a
union all
select
  'stage:' || h.history_id,
  h.changed_at,
  h.changed_by_id,
  h.changed_by,
  'pipeline',
  case when h.old_status is null then 'application_submitted' else 'stage_changed' end,
  'application',
  h.application_id::text,
  jsonb_build_object('from', h.old_status, 'to', h.new_status, 'candidate', c.full_name, 'job', j.title,
                     'candidate_id', c.candidate_id)
from application_status_history h
join applications a on a.application_id = h.application_id
join candidates   c on c.candidate_id   = a.candidate_id
join jobs         j on j.job_id         = a.job_id
union all
select
  'interview:' || ih.history_id,
  ih.created_at,
  ih.performed_by,
  ih.performed_by_name,
  'interviews',
  'interview_' || ih.action,
  'interview',
  ih.interview_id::text,
  jsonb_build_object('round', i.round_name, 'candidate', c.full_name, 'job', j.title, 'candidate_id', c.candidate_id)
from interview_history ih
join interviews   i on i.interview_id   = ih.interview_id
join applications a on a.application_id = i.application_id
join candidates   c on c.candidate_id   = a.candidate_id
join jobs         j on j.job_id         = a.job_id;

revoke all on hr_activity_log from anon, authenticated;
grant select on hr_activity_log to service_role;

commit;

notify pgrst, 'reload schema';
