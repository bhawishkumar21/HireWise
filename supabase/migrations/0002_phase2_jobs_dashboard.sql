-- =============================================================================
--  HireWise — Migration 0002: Phase 2 (HR dashboard & job management)
--
--  Run ONCE in the Supabase SQL Editor, after 0001_initial_schema.sql.
--  The whole migration runs in a single transaction: if any statement fails,
--  nothing is changed.
--
--  What it does
--    1. API-role GRANTs (fixes "permission denied" on newer Supabase projects)
--    2. profiles table linked to auth.users, with role (admin / hr / candidate)
--    3. job_postings → jobs, extended for Phase 2:
--         status draft/published/closed/archived, workplace type, visibility,
--         full description fields, required/optional skills, experience range,
--         education, deadline, vacancies, screening configuration & weights
--    4. Data migration from job_skills_weightage, then that table is dropped
--    5. Business-rule triggers: status transitions, publish rules,
--       delete-only-drafts, applications only to published jobs
--    6. jobs_overview view + hr_dashboard_summary() for the dashboard
--    7. Row Level Security policies (ready for HR authentication)
-- =============================================================================

begin;

-- -----------------------------------------------------------------------------
-- 1. PRIVILEGES
--    The Next.js server talks to PostgREST as service_role. RLS still governs
--    anon/authenticated; service_role bypasses RLS by design.
-- -----------------------------------------------------------------------------
grant usage on schema public to anon, authenticated, service_role;
grant all on all tables    in schema public to service_role;
grant all on all sequences in schema public to service_role;
grant execute on all functions in schema public to service_role;
alter default privileges in schema public grant all on tables    to service_role;
alter default privileges in schema public grant all on sequences to service_role;
alter default privileges in schema public grant execute on functions to service_role;


-- -----------------------------------------------------------------------------
-- 2. PROFILES (one row per auth user)
-- -----------------------------------------------------------------------------
do $$ begin
  create type user_role as enum ('admin', 'hr', 'candidate');
exception when duplicate_object then null; end $$;

create table if not exists profiles (
  id          uuid primary key references auth.users (id) on delete cascade,
  full_name   text not null default '' check (length(full_name) <= 120),
  email       text not null unique check (email = lower(email)),
  role        user_role not null default 'candidate',
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create index if not exists idx_profiles_role on profiles (role);

drop trigger if exists set_updated_at on profiles;
create trigger set_updated_at before update on profiles
  for each row execute function trg_set_updated_at();

-- New sign-ups get a profile automatically. Role defaults to 'candidate';
-- only an admin (or the SQL editor) can promote someone to hr/admin.
create or replace function handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, email, full_name)
  values (new.id, lower(new.email), coalesce(new.raw_user_meta_data ->> 'full_name', ''))
  on conflict (id) do nothing;
  return new;
end $$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function handle_new_user();

-- Role helper for RLS. SECURITY DEFINER so policies can read profiles
-- without recursive RLS evaluation.
create or replace function is_hr()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.profiles
    where id = auth.uid() and role in ('hr', 'admin')
  );
$$;


-- -----------------------------------------------------------------------------
-- 3. JOBS
-- -----------------------------------------------------------------------------
alter table job_postings rename to jobs;
alter index if exists idx_job_postings_status     rename to idx_jobs_status;
alter index if exists idx_job_postings_department rename to idx_jobs_department;

-- 3a. Status: open/closed → draft/published/closed/archived -----------------
drop policy if exists "public read open jobs" on jobs;
drop policy if exists "public read skills of open jobs" on job_skills_weightage;

alter type job_status rename to job_status_legacy;
create type job_status as enum ('draft', 'published', 'closed', 'archived');

alter table jobs alter column status drop default;
alter table jobs
  alter column status type job_status
  using (case status::text when 'open' then 'published' else 'closed' end)::job_status;
alter table jobs alter column status set default 'draft';
drop type job_status_legacy;

do $$ begin
  create type workplace_type as enum ('on_site', 'remote', 'hybrid');
exception when duplicate_object then null; end $$;

do $$ begin
  create type job_visibility as enum ('public', 'internal');
exception when duplicate_object then null; end $$;

-- 3b. Skill-list validation used by CHECK constraints ---------------------
--     Every skill is 1–60 visible characters, at most 30 per list, and no
--     skill appears twice across required + optional (case-insensitive).
create or replace function job_skills_valid(p_required text[], p_optional text[])
returns boolean
language sql
immutable
as $$
  select cardinality(p_required) <= 30
     and cardinality(p_optional) <= 30
     and coalesce((select bool_and(length(btrim(s)) between 1 and 60 and s = btrim(s))
                   from unnest(p_required || p_optional) as s), true)
     and (select count(*) = count(distinct lower(s))
          from unnest(p_required || p_optional) as s);
$$;

-- 3c. New columns -----------------------------------------------------------
alter table jobs
  add column if not exists workplace_type            workplace_type not null default 'on_site',
  add column if not exists summary                   text not null default '',
  add column if not exists responsibilities          text not null default '',
  add column if not exists required_qualifications   text not null default '',
  add column if not exists preferred_qualifications  text not null default '',
  add column if not exists required_skills           text[] not null default '{}',
  add column if not exists optional_skills           text[] not null default '{}',
  add column if not exists minimum_experience        numeric(4,1) not null default 0,
  add column if not exists maximum_experience        numeric(4,1),
  add column if not exists education_requirements    text not null default '',
  add column if not exists application_deadline      date,
  add column if not exists vacancies                 integer not null default 1,
  add column if not exists visibility                job_visibility not null default 'public',
  add column if not exists screening_criteria        text not null default '',
  add column if not exists technical_skills_weight   smallint not null default 40,
  add column if not exists experience_weight         smallint not null default 30,
  add column if not exists education_weight          smallint not null default 15,
  add column if not exists projects_weight           smallint not null default 15,
  add column if not exists created_by                uuid references profiles (id) on delete set null,
  add column if not exists published_at              timestamptz,
  add column if not exists closed_at                 timestamptz,
  add column if not exists archived_at               timestamptz;

-- 3d. Carry existing data over -------------------------------------------
update jobs j set
  required_skills = coalesce((select array_agg(btrim(s.skill_name) order by s.weightage desc, s.skill_name)
                              from job_skills_weightage s
                              where s.job_id = j.job_id and s.is_mandatory), '{}'),
  optional_skills = coalesce((select array_agg(btrim(s.skill_name) order by s.weightage desc, s.skill_name)
                              from job_skills_weightage s
                              where s.job_id = j.job_id and not s.is_mandatory), '{}'),
  summary         = left(coalesce(nullif(j.description, ''), j.title), 300),
  published_at    = case when j.status = 'published' then j.created_at end,
  closed_at       = case when j.status = 'closed' then j.updated_at end;

-- Non-draft jobs must list at least one required skill; promote the old
-- non-mandatory skills when a legacy job had no mandatory ones.
update jobs set required_skills = optional_skills, optional_skills = '{}'
where status <> 'draft' and cardinality(required_skills) = 0;

-- Description is now required, so give legacy rows a placeholder if blank.
update jobs set description = summary where btrim(description) = '';

drop table job_skills_weightage;
drop function if exists create_job_posting(text, integer, text, text, text, numeric, jsonb);

-- 3e. Constraints -------------------------------------------------------------
alter table jobs
  add constraint chk_jobs_summary_len        check (length(btrim(summary)) between 1 and 500),
  add constraint chk_jobs_description_len    check (length(btrim(description)) between 1 and 10000),
  add constraint chk_jobs_location_len       check (length(btrim(location)) between 1 and 120),
  add constraint chk_jobs_text_lengths       check (
        length(responsibilities)         <= 10000
    and length(required_qualifications)  <= 10000
    and length(preferred_qualifications) <= 10000
    and length(education_requirements)   <= 2000
    and length(screening_criteria)       <= 4000),
  add constraint chk_jobs_skills             check (job_skills_valid(required_skills, optional_skills)),
  add constraint chk_jobs_required_skill     check (status = 'draft' or cardinality(required_skills) >= 1),
  add constraint chk_jobs_min_experience     check (minimum_experience between 0 and 50),
  add constraint chk_jobs_experience_range   check (maximum_experience is null
                                                    or (maximum_experience between 0 and 50
                                                        and maximum_experience >= minimum_experience)),
  add constraint chk_jobs_vacancies          check (vacancies between 1 and 1000),
  add constraint chk_jobs_weights_range      check (
        technical_skills_weight between 0 and 100
    and experience_weight       between 0 and 100
    and education_weight        between 0 and 100
    and projects_weight         between 0 and 100),
  add constraint chk_jobs_weights_total      check (
        technical_skills_weight + experience_weight + education_weight + projects_weight = 100);

-- 3f. Indexes for the filters used by the jobs page -------------------------
create index if not exists idx_jobs_employment_type on jobs (employment_type);
create index if not exists idx_jobs_workplace_type  on jobs (workplace_type);
create index if not exists idx_jobs_location        on jobs (lower(location));
create index if not exists idx_jobs_created_at      on jobs (created_at desc);
create index if not exists idx_jobs_deadline        on jobs (application_deadline);
create index if not exists idx_jobs_created_by      on jobs (created_by);


-- -----------------------------------------------------------------------------
-- 4. BUSINESS-RULE TRIGGERS
-- -----------------------------------------------------------------------------

-- 4a. Lifecycle: allowed transitions and publish rules --------------------
--
--     draft     → published | archived
--     published → draft (only with no applications) | closed | archived
--     closed    → published | archived
--     archived  → draft
create or replace function trg_job_lifecycle()
returns trigger language plpgsql as $$
begin
  if tg_op = 'UPDATE' and new.status is distinct from old.status then
    if not (
         (old.status = 'draft'     and new.status in ('published', 'archived'))
      or (old.status = 'published' and new.status in ('draft', 'closed', 'archived'))
      or (old.status = 'closed'    and new.status in ('published', 'archived'))
      or (old.status = 'archived'  and new.status = 'draft')
    ) then
      raise exception 'A % job cannot be moved to %', old.status, new.status
        using errcode = 'HR422';
    end if;

    if old.status = 'published' and new.status = 'draft'
       and exists (select 1 from applications where job_id = new.job_id) then
      raise exception 'This job already has applications — close it instead of unpublishing'
        using errcode = 'HR409';
    end if;

    if new.status = 'closed'   then new.closed_at   := now(); end if;
    if new.status = 'archived' then new.archived_at := now(); end if;
  end if;

  if new.status = 'published'
     and (tg_op = 'INSERT' or old.status is distinct from 'published'
          or new.application_deadline is distinct from old.application_deadline) then
    if new.application_deadline is not null and new.application_deadline < current_date then
      raise exception 'The application deadline is in the past — choose a future date to publish'
        using errcode = 'HR422';
    end if;
    new.published_at := coalesce(new.published_at, now());
  end if;

  return new;
end $$;

drop trigger if exists job_lifecycle on jobs;
create trigger job_lifecycle
  before insert or update on jobs
  for each row execute function trg_job_lifecycle();

-- 4b. Only drafts may be deleted (applications also block via FK RESTRICT)
create or replace function trg_job_delete_guard()
returns trigger language plpgsql as $$
begin
  if old.status <> 'draft' then
    raise exception 'Only draft jobs can be deleted — archive this job instead'
      using errcode = 'HR409';
  end if;
  return old;
end $$;

drop trigger if exists job_delete_guard on jobs;
create trigger job_delete_guard
  before delete on jobs
  for each row execute function trg_job_delete_guard();

-- 4c. Applications only to published jobs that are still open --------------
create or replace function trg_guard_open_job()
returns trigger language plpgsql as $$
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

-- 4d. AI auto-status now reads mandatory skills from jobs.required_skills ----
create or replace function trg_auto_screen_status()
returns trigger language plpgsql as $$
declare
  v_threshold        numeric;
  v_missing_required text[];
begin
  if new.ai_overall_score is null
     or old.ai_overall_score is not distinct from new.ai_overall_score
     or new.status <> 'submitted' then
    return new;
  end if;

  select min_passing_score,
         coalesce(array(
           select r from unnest(required_skills) as r
           where not exists (
             select 1 from jsonb_array_elements_text(new.extracted_skills) as e(skill)
             where lower(btrim(e.skill)) = lower(btrim(r)))
           order by r), '{}')
    into v_threshold, v_missing_required
  from jobs where job_id = new.job_id;

  new.meets_threshold := new.ai_overall_score >= v_threshold
                         and cardinality(v_missing_required) = 0;
  new.parsed_at := coalesce(new.parsed_at, now());
  new.status := case when new.meets_threshold then 'pending_hr'
                     else 'rejected' end::application_status;

  perform set_config('app.changed_by', 'ai-screening', true);
  perform set_config('app.status_note',
    case
      when new.meets_threshold then
        format('Auto-screen passed: score %s ≥ threshold %s', new.ai_overall_score, v_threshold)
      when cardinality(v_missing_required) > 0 then
        format('Auto-rejected: missing required skill(s) %s', array_to_string(v_missing_required, ', '))
      else
        format('Auto-rejected: score %s < threshold %s', new.ai_overall_score, v_threshold)
    end, true);

  return new;
end $$;


-- -----------------------------------------------------------------------------
-- 5. READ MODELS FOR THE HR DASHBOARD
-- -----------------------------------------------------------------------------

-- Jobs with department name and live application count.
drop view if exists jobs_overview;
create view jobs_overview
with (security_invoker = true) as
select
  j.job_id, j.title, j.department_id, d.name as department_name,
  j.employment_type, j.workplace_type, j.location, j.status, j.visibility,
  j.minimum_experience, j.maximum_experience, j.application_deadline, j.vacancies,
  j.created_at, j.updated_at, j.published_at,
  coalesce(ac.application_count, 0)::integer as application_count
from jobs j
join departments d on d.department_id = j.department_id
left join (
  select job_id, count(*) as application_count
  from applications group by job_id
) ac on ac.job_id = j.job_id;

-- All dashboard counters in one round trip.
create or replace function hr_dashboard_summary()
returns jsonb
language sql
stable
as $$
  select jsonb_build_object(
    'total_candidates',       (select count(*) from candidates),
    'candidates_last_7d',     (select count(*) from candidates where created_at >= now() - interval '7 days'),
    'candidates_prev_7d',     (select count(*) from candidates
                               where created_at >= now() - interval '14 days'
                                 and created_at <  now() - interval '7 days'),
    'total_applications',     (select count(*) from applications),
    'applications_last_7d',   (select count(*) from applications where applied_at >= now() - interval '7 days'),
    'applications_prev_7d',   (select count(*) from applications
                               where applied_at >= now() - interval '14 days'
                                 and applied_at <  now() - interval '7 days'),
    'active_jobs',            (select count(*) from jobs where status = 'published'),
    'shortlisted_candidates', (select count(distinct candidate_id) from applications
                               where status in ('approved', 'scheduled')),
    'rejected_candidates',    (select count(distinct candidate_id) from applications where status = 'rejected'),
    'scheduled_interviews',   (select count(*) from interview_schedules where status = 'scheduled'),
    'status_counts',          (select coalesce(jsonb_object_agg(status, n), '{}'::jsonb)
                               from (select status, count(*) as n from applications group by status) s),
    'funnel', jsonb_build_object(
       'applied',      (select count(*) from applications),
       'screened',     (select count(*) from applications where status <> 'submitted'),
       'shortlisted',  (select count(*) from applications where status in ('approved', 'scheduled')),
       'interviewing', (select count(*) from applications where status = 'scheduled'))
  );
$$;


-- -----------------------------------------------------------------------------
-- 6. ROW LEVEL SECURITY
--    service_role (the Next.js server) bypasses RLS. These policies define
--    what signed-in HR users and the public may do once auth is enabled.
-- -----------------------------------------------------------------------------
alter table profiles enable row level security;

drop policy if exists "read own profile or hr" on profiles;
create policy "read own profile or hr" on profiles
  for select to authenticated
  using (id = auth.uid() or is_hr());

drop policy if exists "update own profile" on profiles;
create policy "update own profile" on profiles
  for update to authenticated
  using (id = auth.uid()) with check (id = auth.uid());

-- Users may change only their name; role changes need service_role/admin.
revoke all on profiles from anon, authenticated;
grant select on profiles to authenticated;
grant update (full_name) on profiles to authenticated;

-- Jobs: public sees published, public-visibility jobs; HR manages all.
drop policy if exists "public read published jobs" on jobs;
create policy "public read published jobs" on jobs
  for select to anon, authenticated
  using (status = 'published' and visibility = 'public');

drop policy if exists "hr manage jobs" on jobs;
create policy "hr manage jobs" on jobs
  for all to authenticated
  using (is_hr()) with check (is_hr());

drop policy if exists "hr manage departments" on departments;
create policy "hr manage departments" on departments
  for all to authenticated
  using (is_hr()) with check (is_hr());

-- HR read access to recruitment data (used by later phases).
drop policy if exists "hr read candidates" on candidates;
create policy "hr read candidates" on candidates for select to authenticated using (is_hr());
drop policy if exists "hr read applications" on applications;
create policy "hr read applications" on applications for select to authenticated using (is_hr());
drop policy if exists "hr read status history" on application_status_history;
create policy "hr read status history" on application_status_history for select to authenticated using (is_hr());
drop policy if exists "hr read interviews" on interview_schedules;
create policy "hr read interviews" on interview_schedules for select to authenticated using (is_hr());

-- Table privileges for the API roles (RLS above filters the rows).
grant select on departments, jobs to anon;
grant select, insert, update, delete on departments, jobs to authenticated;
grant select on candidates, applications, application_status_history, interview_schedules to authenticated;

-- Views and dashboard function are server-only.
revoke all on jobs_overview from anon, authenticated;
grant select on jobs_overview, applications_full_view, candidates_anonymized_view to service_role;
revoke execute on function hr_dashboard_summary() from public, anon, authenticated;
grant execute on function hr_dashboard_summary() to service_role;
revoke execute on function job_skills_valid(text[], text[]) from public;
grant execute on function job_skills_valid(text[], text[]) to anon, authenticated, service_role;
grant execute on function is_hr() to anon, authenticated, service_role;

commit;
