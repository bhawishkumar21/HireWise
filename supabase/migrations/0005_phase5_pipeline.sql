-- =============================================================================
--  HireWise — Migration 0005: Phase 5 (recruitment pipeline & applications)
--
--  Run ONCE in the Supabase SQL Editor, after 0004. Single transaction.
--
--  What it does
--    1. application_status → the 8 pipeline stages (existing rows mapped)
--    2. applications: selected resume, assigned HR user, AI screening link
--    3. application_status_history: responsible HR user, immutable
--    4. application_notes and application_rejections
--    5. change_application_status(): atomic status change + history +
--       rejection record (the ONLY supported way to change a status)
--    6. assign_application(), submit_application() (candidate apply)
--    7. AI: screenings link to applications; AI scores never change status
--    8. Candidate-facing views (no internal notes, reasons or HR names)
--    9. Dashboard read models updated for the new stages
--   10. Row Level Security
--   11. Retires the legacy n8n functions record_hr_decision() and
--       submit_ai_screening()
-- =============================================================================

begin;

-- -----------------------------------------------------------------------------
-- 1. STATUS: 5 legacy values → 8 pipeline stages
-- -----------------------------------------------------------------------------
-- Objects that depend on applications.status are recreated afterwards.
drop view if exists applications_full_view;
drop view if exists candidates_anonymized_view;
drop function if exists record_hr_decision(uuid, text, uuid, interview_mode, text, text, text);
-- Legacy n8n write path (returned the old status type); retired with n8n.
drop function if exists submit_ai_screening(uuid, numeric, jsonb, jsonb, jsonb, text);

alter type application_status rename to application_status_legacy;
create type application_status as enum (
  'applied', 'screening', 'under_review', 'shortlisted',
  'interview_scheduled', 'interview_completed', 'selected', 'rejected');

-- STRICT: NULL in → NULL out (history rows for the first insert have no old status).
create or replace function pg_temp.map_status(s application_status_legacy)
returns application_status language sql immutable strict as $$
  select case s::text
    when 'submitted'  then 'applied'
    when 'pending_hr' then 'under_review'
    when 'approved'   then 'shortlisted'
    when 'scheduled'  then 'interview_scheduled'
    else 'rejected' end::application_status;
$$;

alter table applications alter column status drop default;
alter table applications alter column status type application_status using pg_temp.map_status(status);
alter table applications alter column status set default 'applied';

alter table application_status_history
  alter column old_status type application_status using pg_temp.map_status(old_status),
  alter column new_status type application_status using pg_temp.map_status(new_status);

drop function pg_temp.map_status(application_status_legacy);
drop type application_status_legacy;


-- -----------------------------------------------------------------------------
-- 2. APPLICATIONS
-- -----------------------------------------------------------------------------
alter table applications
  -- The profile resume chosen when applying. RESTRICT: a resume attached to an
  -- application can't be deleted, so the submitted document is preserved.
  add column if not exists resume_id    uuid references candidate_resumes (resume_id) on delete restrict,
  add column if not exists assigned_to  uuid references profiles (id) on delete set null,
  add column if not exists screening_id uuid references resume_screenings (screening_id) on delete set null;

-- Legacy rows point at the old bucket via resume_path; new rows use resume_id.
alter table applications alter column resume_path drop not null;
alter table applications add constraint chk_application_resume check (resume_id is not null or resume_path is not null);

create index if not exists idx_applications_assigned  on applications (assigned_to);
create index if not exists idx_applications_resume    on applications (resume_id);
create index if not exists idx_applications_candidate on applications (candidate_id);
create index if not exists idx_applications_updated   on applications (updated_at desc);
-- uq_application_candidate_job (0001) already prevents duplicate applications;
-- HireWise has no re-application policy.

-- Re-declared with a pinned search_path: it also fires from SECURITY DEFINER
-- submit_application(), which runs with an empty search_path.
create or replace function trg_guard_open_job()
returns trigger language plpgsql
set search_path = public
as $$
begin
  if not exists (
    select 1 from jobs
    where job_id = new.job_id
      and status = 'published'
      and (application_deadline is null or application_deadline >= current_date)
  ) then
    raise exception 'Job % is not accepting applications', new.job_id
      using errcode = 'HR422';
  end if;
  return new;
end $$;

-- Applications are records of what happened: they are never deleted.
create or replace function trg_application_no_delete()
returns trigger language plpgsql set search_path = public as $$
begin
  raise exception 'Applications are kept as recruitment records and cannot be deleted — reject the application instead'
    using errcode = 'HR409';
end $$;

drop trigger if exists application_no_delete on applications;
create trigger application_no_delete before delete on applications
  for each row execute function trg_application_no_delete();


-- -----------------------------------------------------------------------------
-- 3. STATUS HISTORY: responsible user + immutability
-- -----------------------------------------------------------------------------
alter table application_status_history
  add column if not exists changed_by_id uuid references profiles (id) on delete set null;
create index if not exists idx_status_history_recent on application_status_history (changed_at desc);

-- History rows are written once, by the trigger below, and never changed.
create or replace function trg_history_immutable()
returns trigger language plpgsql set search_path = public as $$
begin
  raise exception 'Status history cannot be changed or deleted' using errcode = 'HR409';
end $$;

drop trigger if exists history_immutable on application_status_history;
create trigger history_immutable before update or delete on application_status_history
  for each row execute function trg_history_immutable();

-- Logs inserts and every status change with server time and the acting user
-- (passed transaction-locally by change_application_status / submit_application).
create or replace function trg_log_status_change()
returns trigger language plpgsql
set search_path = public
as $$
declare
  v_actor uuid := nullif(current_setting('app.actor_id', true), '')::uuid;
  v_label text := nullif(current_setting('app.changed_by', true), '');
  v_note  text := nullif(current_setting('app.status_note', true), '');
begin
  if tg_op = 'INSERT' then
    insert into application_status_history (application_id, old_status, new_status, changed_by, changed_by_id, note)
    values (new.application_id, null, new.status, coalesce(v_label, 'candidate'), v_actor, coalesce(v_note, 'Application submitted'));
  elsif new.status is distinct from old.status then
    insert into application_status_history (application_id, old_status, new_status, changed_by, changed_by_id, note)
    values (new.application_id, old.status, new.status, coalesce(v_label, 'system'), v_actor, v_note);
  end if;
  return null;
end $$;

drop trigger if exists log_status_change on applications;
create trigger log_status_change
  after insert or update on applications
  for each row execute function trg_log_status_change();


-- -----------------------------------------------------------------------------
-- 4. NOTES & REJECTIONS
-- -----------------------------------------------------------------------------
create table if not exists application_notes (
  note_id         uuid primary key default gen_random_uuid(),
  application_id  uuid not null references applications (application_id) on delete restrict,
  author_id       uuid references profiles (id) on delete set null,
  author_name     text not null,          -- snapshot, survives account removal
  note_content    text not null check (length(btrim(note_content)) between 1 and 5000),
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);
create index if not exists idx_notes_application on application_notes (application_id, created_at desc);

drop trigger if exists set_updated_at on application_notes;
create trigger set_updated_at before update on application_notes
  for each row execute function trg_set_updated_at();

do $$ begin
  create type rejection_category as enum
    ('skills_mismatch', 'insufficient_experience', 'education_not_met', 'requirements_mismatch', 'other');
exception when duplicate_object then null; end $$;

create table if not exists application_rejections (
  rejection_id        uuid primary key default gen_random_uuid(),
  application_id      uuid not null references applications (application_id) on delete restrict,
  rejected_by         uuid references profiles (id) on delete set null,
  rejected_by_name    text not null,
  rejection_category  rejection_category not null,
  rejection_reason    text not null check (length(btrim(rejection_reason)) between 10 and 2000),
  created_at          timestamptz not null default now(),
  -- Set when HR reopens the application; the record itself is kept.
  reversed_at         timestamptz,
  reversed_by         uuid references profiles (id) on delete set null
);
create index if not exists idx_rejections_application on application_rejections (application_id, created_at desc);
-- At most one active rejection per application.
create unique index if not exists uq_active_rejection on application_rejections (application_id) where reversed_at is null;


-- -----------------------------------------------------------------------------
-- 5. ATOMIC STATUS CHANGE
-- -----------------------------------------------------------------------------
create or replace function change_application_status(
  p_application_id      uuid,
  p_new_status          application_status,
  p_actor               uuid,
  p_note                text default null,
  p_rejection_category  rejection_category default null,
  p_rejection_reason    text default null,
  p_override            boolean default false
) returns jsonb
language plpgsql
set search_path = public
as $$
declare
  v_app     applications%rowtype;
  v_actor   profiles%rowtype;
begin
  select * into v_actor from profiles where id = p_actor;
  if not found or v_actor.role not in ('hr', 'admin') then
    raise exception 'Only HR users can change application status' using errcode = 'HR403';
  end if;

  select * into v_app from applications where application_id = p_application_id for update;
  if not found then
    raise exception 'Application not found' using errcode = 'HR404';
  end if;
  if v_app.status = p_new_status then
    raise exception 'The application is already in this stage' using errcode = 'HR422';
  end if;

  -- Selected / rejected are closing decisions: reopening needs an explicit override and a reason.
  if v_app.status in ('selected', 'rejected') then
    if not p_override then
      raise exception 'This application is %. Reopen it with an override and a note.', replace(v_app.status::text, '_', ' ')
        using errcode = 'HR409';
    end if;
    if p_note is null or length(btrim(p_note)) < 5 then
      raise exception 'Explain why the application is being reopened' using errcode = 'HR422';
    end if;
  end if;

  if p_new_status = 'rejected' then
    if p_rejection_category is null or p_rejection_reason is null or length(btrim(p_rejection_reason)) < 10 then
      raise exception 'A rejection needs a category and an explanation of at least 10 characters' using errcode = 'HR422';
    end if;
    insert into application_rejections (application_id, rejected_by, rejected_by_name, rejection_category, rejection_reason)
    values (p_application_id, p_actor, v_actor.full_name, p_rejection_category, btrim(p_rejection_reason));
  end if;

  if v_app.status = 'rejected' then
    update application_rejections set reversed_at = now(), reversed_by = p_actor
    where application_id = p_application_id and reversed_at is null;
  end if;

  perform set_config('app.actor_id', p_actor::text, true);
  perform set_config('app.changed_by', coalesce(nullif(v_actor.full_name, ''), v_actor.email), true);
  perform set_config('app.status_note', coalesce(btrim(p_note), ''), true);

  update applications set status = p_new_status where application_id = p_application_id;

  perform set_config('app.actor_id', '', true);
  perform set_config('app.changed_by', '', true);
  perform set_config('app.status_note', '', true);

  return jsonb_build_object('application_id', p_application_id, 'old_status', v_app.status, 'status', p_new_status);
end $$;

create or replace function assign_application(p_application_id uuid, p_assignee uuid, p_actor uuid)
returns void
language plpgsql
set search_path = public
as $$
begin
  if not exists (select 1 from profiles where id = p_actor and role in ('hr', 'admin')) then
    raise exception 'Only HR users can assign applications' using errcode = 'HR403';
  end if;
  if p_assignee is not null and not exists (select 1 from profiles where id = p_assignee and role in ('hr', 'admin')) then
    raise exception 'Applications can only be assigned to HR users' using errcode = 'HR422';
  end if;
  update applications set assigned_to = p_assignee where application_id = p_application_id;
  if not found then
    raise exception 'Application not found' using errcode = 'HR404';
  end if;
end $$;


-- -----------------------------------------------------------------------------
-- 6. CANDIDATE APPLY (signed-in candidates, own profile & resume only)
-- -----------------------------------------------------------------------------
create or replace function submit_application(p_job_id uuid, p_resume_id uuid)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_candidate uuid := public.current_candidate_id();
  v_id        uuid;
begin
  if v_candidate is null then
    raise exception 'Sign in with a candidate account to apply' using errcode = 'HR401';
  end if;
  if not exists (
    select 1 from public.jobs
    where job_id = p_job_id and status = 'published' and visibility = 'public'
      and (application_deadline is null or application_deadline >= current_date)
  ) then
    raise exception 'This job is not accepting applications' using errcode = 'HR422';
  end if;
  if not exists (select 1 from public.candidate_resumes where resume_id = p_resume_id and candidate_id = v_candidate) then
    raise exception 'Choose one of your own resumes' using errcode = 'HR403';
  end if;
  if exists (select 1 from public.applications where candidate_id = v_candidate and job_id = p_job_id) then
    raise exception 'You have already applied for this job' using errcode = 'HR409';
  end if;

  perform set_config('app.changed_by', 'candidate', true);
  perform set_config('app.status_note', 'Application submitted', true);
  insert into public.applications (candidate_id, job_id, resume_id, status)
  values (v_candidate, p_job_id, p_resume_id, 'applied')
  returning application_id into v_id;
  perform set_config('app.changed_by', '', true);
  perform set_config('app.status_note', '', true);
  return v_id;
end $$;


-- -----------------------------------------------------------------------------
-- 7. AI INTEGRATION — advisory only
-- -----------------------------------------------------------------------------
-- The legacy n8n score path no longer moves applications between stages.
create or replace function trg_auto_screen_status()
returns trigger language plpgsql
set search_path = public
as $$
declare
  v_threshold numeric;
begin
  if new.ai_overall_score is null or old.ai_overall_score is not distinct from new.ai_overall_score then
    return new;
  end if;
  select min_passing_score into v_threshold from jobs where job_id = new.job_id;
  new.meets_threshold := new.ai_overall_score >= v_threshold;
  new.parsed_at := coalesce(new.parsed_at, now());
  return new;  -- status unchanged: HR decides
end $$;

-- A completed screening becomes the application's current AI reference.
create or replace function trg_link_screening()
returns trigger language plpgsql
set search_path = public
as $$
begin
  if new.status = 'completed' and old.status is distinct from 'completed' and new.job_id is not null then
    update applications set screening_id = new.screening_id
    where candidate_id = new.candidate_id and job_id = new.job_id;
  end if;
  return null;
end $$;

drop trigger if exists link_screening on resume_screenings;
create trigger link_screening after update of status on resume_screenings
  for each row execute function trg_link_screening();


-- -----------------------------------------------------------------------------
-- 8. VIEWS
-- -----------------------------------------------------------------------------
-- Recreated (dropped in step 1) with the same columns as before. The score now
-- comes from the application's linked AI screening (Phase 4), falling back to
-- the legacy n8n column.
create view applications_full_view
with (security_invoker = true) as
select
  a.application_id, a.candidate_id,
  'CAND-' || upper(left(md5(a.candidate_id::text), 8)) as candidate_code,
  a.job_id, j.title as job_title, d.name as department, j.min_passing_score,
  c.full_name, c.email, c.phone, a.resume_path, a.status,
  coalesce(sc.overall_match_score, a.ai_overall_score) as ai_overall_score, a.ai_score_breakdown, a.extracted_skills, a.missing_skills, a.ai_summary,
  a.meets_threshold, a.applied_at, a.parsed_at, a.updated_at,
  s.start_time as interview_start, s.end_time as interview_end, i.full_name as interviewer_name,
  isch.mode as interview_mode, isch.meeting_link
from applications a
join candidates   c on c.candidate_id = a.candidate_id
join jobs         j on j.job_id = a.job_id
join departments  d on d.department_id = j.department_id
left join resume_screenings        sc   on sc.screening_id = a.screening_id
left join interview_schedules      isch on isch.application_id = a.application_id
left join interviewer_availability s    on s.slot_id = isch.slot_id
left join interviewers             i    on i.interviewer_id = s.interviewer_id;

create view candidates_anonymized_view
with (security_invoker = true) as
select
  a.application_id,
  'CAND-' || upper(left(md5(a.candidate_id::text), 8)) as candidate_code,
  a.job_id, j.title as job_title, d.name as department, j.min_passing_score, a.status,
  a.ai_overall_score, a.ai_score_breakdown, a.extracted_skills, a.missing_skills, a.ai_summary,
  a.meets_threshold, a.applied_at, a.parsed_at, a.updated_at,
  s.start_time as interview_start, s.end_time as interview_end, i.full_name as interviewer_name,
  isch.mode as interview_mode, isch.meeting_link
from applications a
join jobs         j on j.job_id = a.job_id
join departments  d on d.department_id = j.department_id
left join interview_schedules      isch on isch.application_id = a.application_id
left join interviewer_availability s    on s.slot_id = isch.slot_id
left join interviewers             i    on i.interviewer_id = s.interviewer_id;

-- HR pipeline read model: one row per application with everything a card needs.
drop view if exists pipeline_applications;
create view pipeline_applications
with (security_invoker = true) as
select
  a.application_id, a.candidate_id, a.job_id, a.resume_id, a.status, a.applied_at, a.updated_at,
  a.assigned_to, hr.full_name as assigned_name,
  c.full_name as candidate_name, c.email as candidate_email, c.profile_picture_path,
  j.title as job_title, j.department_id, d.name as department,
  sc.screening_id, sc.status as screening_status, sc.overall_match_score, sc.recommendation,
  coalesce(sk.top_skills, '{}') as top_skills
from applications a
join candidates  c on c.candidate_id = a.candidate_id
join jobs        j on j.job_id = a.job_id
join departments d on d.department_id = j.department_id
left join profiles hr on hr.id = a.assigned_to
left join resume_screenings sc on sc.screening_id = a.screening_id
left join lateral (
  select (array_agg(s.skill_name order by s.created_at))[1:4] as top_skills
  from candidate_skills s where s.candidate_id = a.candidate_id and s.category = 'technical'
) sk on true;

-- Candidate-facing views: filtered to the signed-in candidate, without
-- internal notes, rejection reasons, assignees or AI data.
drop view if exists my_applications;
create view my_applications
with (security_barrier = true) as
select
  a.application_id, a.job_id, j.title as job_title, d.name as department,
  j.location, j.employment_type, j.workplace_type,
  a.status, a.applied_at, a.updated_at,
  r.original_file_name as resume_file_name
from public.applications a
join public.jobs j        on j.job_id = a.job_id
join public.departments d on d.department_id = j.department_id
left join public.candidate_resumes r on r.resume_id = a.resume_id
where a.candidate_id = public.current_candidate_id();

drop view if exists my_application_history;
create view my_application_history
with (security_barrier = true) as
select h.history_id, h.application_id, h.old_status, h.new_status, h.changed_at
from public.application_status_history h
join public.applications a on a.application_id = h.application_id
where a.candidate_id = public.current_candidate_id();


-- -----------------------------------------------------------------------------
-- 9. DASHBOARD READ MODELS
-- -----------------------------------------------------------------------------
create or replace function hr_dashboard_summary()
returns jsonb
language sql
stable
set search_path = public
as $$
  select jsonb_build_object(
    'total_candidates',       (select count(*) from candidates),
    'candidates_last_7d',     (select count(*) from candidates where created_at >= now() - interval '7 days'),
    'candidates_prev_7d',     (select count(*) from candidates where created_at >= now() - interval '14 days' and created_at < now() - interval '7 days'),
    'total_applications',     (select count(*) from applications),
    'applications_last_7d',   (select count(*) from applications where applied_at >= now() - interval '7 days'),
    'applications_prev_7d',   (select count(*) from applications where applied_at >= now() - interval '14 days' and applied_at < now() - interval '7 days'),
    'active_jobs',            (select count(*) from jobs where status = 'published'),
    'shortlisted_candidates', (select count(distinct candidate_id) from applications
                               where status in ('shortlisted', 'interview_scheduled', 'interview_completed', 'selected')),
    'rejected_candidates',    (select count(distinct candidate_id) from applications where status = 'rejected'),
    'scheduled_interviews',   (select count(*) from applications where status = 'interview_scheduled'),
    'status_counts',          (select coalesce(jsonb_object_agg(status, n), '{}'::jsonb)
                               from (select status, count(*) as n from applications group by status) s),
    'funnel', jsonb_build_object(
       'applied',     (select count(*) from applications),
       'reviewed',    (select count(*) from applications where status not in ('applied', 'screening')),
       'shortlisted', (select count(*) from applications where status in ('shortlisted', 'interview_scheduled', 'interview_completed', 'selected')),
       'interviewed', (select count(*) from applications where status in ('interview_completed', 'selected')),
       'selected',    (select count(*) from applications where status = 'selected'))
  );
$$;


-- -----------------------------------------------------------------------------
-- 10. ROW LEVEL SECURITY & GRANTS
--     HR: via is_hr(). Candidates: only the my_* views and submit_application().
--     The Next.js server verifies the HR session, then calls the functions
--     above as service_role with the verified user as p_actor.
-- -----------------------------------------------------------------------------
alter table application_notes      enable row level security;
alter table application_rejections enable row level security;

drop policy if exists "hr read notes" on application_notes;
create policy "hr read notes" on application_notes for select to authenticated using (is_hr());
drop policy if exists "hr add own notes" on application_notes;
create policy "hr add own notes" on application_notes for insert to authenticated with check (is_hr() and author_id = auth.uid());
drop policy if exists "hr edit own notes" on application_notes;
create policy "hr edit own notes" on application_notes for update to authenticated
  using (is_hr() and author_id = auth.uid()) with check (is_hr() and author_id = auth.uid());
drop policy if exists "hr delete own notes" on application_notes;
create policy "hr delete own notes" on application_notes for delete to authenticated using (is_hr() and author_id = auth.uid());

drop policy if exists "hr read rejections" on application_rejections;
create policy "hr read rejections" on application_rejections for select to authenticated using (is_hr());

revoke all on application_notes, application_rejections from anon;
grant select, insert, update, delete on application_notes to authenticated;
grant select on application_rejections to authenticated;
grant all on application_notes, application_rejections to service_role;

-- Applications & history change only through the functions above.
revoke insert, update, delete on applications, application_status_history from anon, authenticated;
grant select on applications, application_status_history to authenticated;   -- RLS: HR only

revoke all on pipeline_applications from anon, authenticated;
grant select on pipeline_applications to service_role;
revoke all on my_applications, my_application_history from anon;
grant select on my_applications, my_application_history to authenticated;

revoke execute on function change_application_status(uuid, application_status, uuid, text, rejection_category, text, boolean) from public, anon, authenticated;
revoke execute on function assign_application(uuid, uuid, uuid) from public, anon, authenticated;
grant execute on function change_application_status(uuid, application_status, uuid, text, rejection_category, text, boolean) to service_role;
grant execute on function assign_application(uuid, uuid, uuid) to service_role;
revoke execute on function submit_application(uuid, uuid) from public, anon;
grant execute on function submit_application(uuid, uuid) to authenticated;

commit;

-- -----------------------------------------------------------------------------
-- After running: make your first HR user (run separately, once per person)
--   1. Supabase → Authentication → Users → Add user (tick "Auto confirm").
--   2. update public.profiles set role = 'admin' where email = 'you@company.com';
--      (use 'hr' for recruiters). Then sign in at /hr-sign-in.
-- -----------------------------------------------------------------------------
