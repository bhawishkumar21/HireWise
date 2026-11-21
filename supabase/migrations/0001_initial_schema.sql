-- =============================================================================
--  Automated HR Resume Screening & Recruitment Management System
--  PostgreSQL / Supabase schema  —  Phase 1
--
--  STATUS: already applied to the project database (formerly supabase/schema.sql).
--  Do NOT re-run it after 0002 — 0002 renames job_postings → jobs and removes
--  job_skills_weightage. On a brand-new database, run 0001 then 0002 in order.
--
--  Known gap fixed in 0002: newer Supabase projects do not auto-grant table
--  privileges to the API roles, so this file alone leaves service_role with
--  "permission denied". 0002 adds explicit GRANTs.
--
--  Contents
--    1. Enum types
--    2. Tables (+ constraints, indexes)
--    3. Trigger functions: updated_at, closed-job guard, AI auto-status, audit log
--    4. Views: applications_full_view, candidates_anonymized_view
--    5. Stored procedures (RPC): create_job_posting, record_hr_decision,
--       submit_ai_screening
--    6. Row Level Security + grants
--    7. Storage bucket for resumes
--    8. Seed data (departments, interviewers, availability slots, sample jobs)
-- =============================================================================


-- -----------------------------------------------------------------------------
-- 1. ENUM TYPES
-- -----------------------------------------------------------------------------
do $$ begin
  create type application_status as enum
    ('submitted', 'pending_hr', 'approved', 'rejected', 'scheduled');
exception when duplicate_object then null; end $$;

do $$ begin
  create type job_status as enum ('open', 'closed');
exception when duplicate_object then null; end $$;

do $$ begin
  create type interview_mode as enum ('online', 'onsite', 'phone');
exception when duplicate_object then null; end $$;

do $$ begin
  create type interview_status as enum ('scheduled', 'completed', 'cancelled');
exception when duplicate_object then null; end $$;


-- -----------------------------------------------------------------------------
-- 2. TABLES
-- -----------------------------------------------------------------------------

-- Departments --------------------------------------------------------------
create table if not exists departments (
  department_id  serial primary key,
  name           text not null unique check (length(trim(name)) > 0),
  created_at     timestamptz not null default now()
);

-- Job postings -------------------------------------------------------------
create table if not exists job_postings (
  job_id             uuid primary key default gen_random_uuid(),
  title              text not null check (length(trim(title)) between 3 and 150),
  department_id      integer not null references departments (department_id)
                       on update cascade on delete restrict,
  description        text not null default '',
  location           text not null default 'Remote',
  employment_type    text not null default 'Full-time'
                       check (employment_type in ('Full-time', 'Part-time', 'Contract', 'Internship')),
  min_passing_score  numeric(5,2) not null default 70
                       check (min_passing_score between 0 and 100),
  status             job_status not null default 'open',
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now()
);
create index if not exists idx_job_postings_status on job_postings (status);
create index if not exists idx_job_postings_department on job_postings (department_id);

-- Skill weightage rules per job (1 job : N skills) -------------------------
create table if not exists job_skills_weightage (
  skill_id      uuid primary key default gen_random_uuid(),
  job_id        uuid not null references job_postings (job_id) on delete cascade,
  skill_name    text not null check (length(trim(skill_name)) between 1 and 80),
  weightage     numeric(5,2) not null check (weightage > 0 and weightage <= 100),
  is_mandatory  boolean not null default false,
  created_at    timestamptz not null default now()
);
-- A skill may appear only once per job (case-insensitive).
create unique index if not exists uq_job_skill_name
  on job_skills_weightage (job_id, lower(skill_name));

-- Candidates (one row per person, identified by e-mail) --------------------
create table if not exists candidates (
  candidate_id  uuid primary key default gen_random_uuid(),
  full_name     text not null check (length(trim(full_name)) between 2 and 120),
  email         text not null unique
                  check (email = lower(email) and email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  phone         text not null check (phone ~ '^\+?[0-9 ()-]{7,20}$'),
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);

-- Applications (candidate M : N job, resolved here) ------------------------
create table if not exists applications (
  application_id      uuid primary key default gen_random_uuid(),
  candidate_id        uuid not null references candidates (candidate_id) on delete cascade,
  job_id              uuid not null references job_postings (job_id) on delete restrict,
  resume_path         text not null,               -- object path in storage bucket "resumes"
  status              application_status not null default 'submitted',
  -- AI screening output (written by n8n after parsing the resume)
  ai_overall_score    numeric(5,2) check (ai_overall_score between 0 and 100),
  ai_score_breakdown  jsonb,                       -- granular per-criterion scores
  extracted_skills    jsonb not null default '[]'::jsonb,  -- ["React", "SQL", ...]
  missing_skills      jsonb not null default '[]'::jsonb,  -- ["Docker", ...]
  ai_summary          text,
  meets_threshold     boolean,                     -- set by the auto-status trigger
  parsed_at           timestamptz,
  applied_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now(),
  -- Business rule: one application per candidate per job.
  constraint uq_application_candidate_job unique (candidate_id, job_id),
  constraint chk_extracted_skills_array check (jsonb_typeof(extracted_skills) = 'array'),
  constraint chk_missing_skills_array   check (jsonb_typeof(missing_skills) = 'array'),
  constraint chk_breakdown_object
    check (ai_score_breakdown is null or jsonb_typeof(ai_score_breakdown) = 'object')
);
create index if not exists idx_applications_job on applications (job_id);
create index if not exists idx_applications_status on applications (status);
create index if not exists idx_applications_applied_at on applications (applied_at desc);

-- Audit log of every status transition ------------------------------------
create table if not exists application_status_history (
  history_id      bigint generated always as identity primary key,
  application_id  uuid not null references applications (application_id) on delete cascade,
  old_status      application_status,              -- null for the initial insert
  new_status      application_status not null,
  changed_by      text not null default 'system',
  note            text,
  changed_at      timestamptz not null default now()
);
create index if not exists idx_status_history_app
  on application_status_history (application_id, changed_at);

-- Interviewers -------------------------------------------------------------
create table if not exists interviewers (
  interviewer_id  uuid primary key default gen_random_uuid(),
  full_name       text not null,
  email           text not null unique check (email = lower(email)),
  department_id   integer references departments (department_id) on delete set null,
  created_at      timestamptz not null default now()
);

-- Interviewer availability slots ------------------------------------------
create table if not exists interviewer_availability (
  slot_id         uuid primary key default gen_random_uuid(),
  interviewer_id  uuid not null references interviewers (interviewer_id) on delete cascade,
  start_time      timestamptz not null,
  end_time        timestamptz not null,
  is_booked       boolean not null default false,
  constraint chk_slot_time_order check (end_time > start_time),
  constraint uq_interviewer_slot unique (interviewer_id, start_time)
);
create index if not exists idx_open_slots
  on interviewer_availability (start_time) where not is_booked;

-- Interview schedules (application 1 : 0..1 interview, slot 1 : 0..1) -----
create table if not exists interview_schedules (
  schedule_id     uuid primary key default gen_random_uuid(),
  application_id  uuid not null unique references applications (application_id) on delete cascade,
  slot_id         uuid not null unique references interviewer_availability (slot_id) on delete restrict,
  mode            interview_mode not null default 'online',
  meeting_link    text,
  status          interview_status not null default 'scheduled',
  scheduled_by    text not null default 'hr',
  created_at      timestamptz not null default now()
);


-- -----------------------------------------------------------------------------
-- 3. TRIGGER FUNCTIONS
-- -----------------------------------------------------------------------------

-- 3a. Generic updated_at maintenance --------------------------------------
create or replace function trg_set_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at := now();
  return new;
end $$;

drop trigger if exists set_updated_at on job_postings;
create trigger set_updated_at before update on job_postings
  for each row execute function trg_set_updated_at();

drop trigger if exists set_updated_at on candidates;
create trigger set_updated_at before update on candidates
  for each row execute function trg_set_updated_at();

drop trigger if exists set_updated_at on applications;
create trigger set_updated_at before update on applications
  for each row execute function trg_set_updated_at();

-- 3b. Reject applications to closed / missing jobs ------------------------
create or replace function trg_guard_open_job()
returns trigger language plpgsql as $$
begin
  if not exists (select 1 from job_postings where job_id = new.job_id and status = 'open') then
    raise exception 'Job % is not open for applications', new.job_id
      using errcode = 'HR422';
  end if;
  return new;
end $$;

drop trigger if exists guard_open_job on applications;
create trigger guard_open_job before insert on applications
  for each row execute function trg_guard_open_job();

-- 3c. AUTO-STATUS: when n8n writes the AI score, move the application from
--     'submitted' to 'pending_hr' (passes) or 'rejected' (fails).
--     A candidate passes when score >= job.min_passing_score AND every
--     mandatory skill of the job is present in extracted_skills.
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

  select min_passing_score into v_threshold
  from job_postings where job_id = new.job_id;

  select coalesce(array_agg(s.skill_name order by s.skill_name), '{}')
    into v_missing_required
  from job_skills_weightage s
  where s.job_id = new.job_id
    and s.is_mandatory
    and not exists (
      select 1 from jsonb_array_elements_text(new.extracted_skills) as e(skill)
      where lower(trim(e.skill)) = lower(trim(s.skill_name))
    );

  new.meets_threshold := new.ai_overall_score >= v_threshold
                         and cardinality(v_missing_required) = 0;
  new.parsed_at := coalesce(new.parsed_at, now());
  new.status := case when new.meets_threshold then 'pending_hr'
                     else 'rejected' end::application_status;

  -- Context consumed by the audit trigger below (transaction-local).
  perform set_config('app.changed_by', 'ai-screening', true);
  perform set_config('app.status_note',
    case
      when new.meets_threshold then
        format('Auto-screen passed: score %s ≥ threshold %s', new.ai_overall_score, v_threshold)
      when cardinality(v_missing_required) > 0 then
        format('Auto-rejected: missing mandatory skill(s) %s', array_to_string(v_missing_required, ', '))
      else
        format('Auto-rejected: score %s < threshold %s', new.ai_overall_score, v_threshold)
    end, true);

  return new;
end $$;

drop trigger if exists auto_screen_status on applications;
create trigger auto_screen_status
  before update of ai_overall_score on applications
  for each row execute function trg_auto_screen_status();

-- 3d. AUDIT LOG: record every insert and every status change --------------
create or replace function trg_log_status_change()
returns trigger language plpgsql as $$
declare
  v_by   text := coalesce(nullif(current_setting('app.changed_by', true), ''), 'system');
  v_note text := nullif(current_setting('app.status_note', true), '');
begin
  if tg_op = 'INSERT' then
    insert into application_status_history (application_id, old_status, new_status, changed_by, note)
    values (new.application_id, null, new.status, 'candidate', 'Application submitted');
  elsif new.status is distinct from old.status then
    insert into application_status_history (application_id, old_status, new_status, changed_by, note)
    values (new.application_id, old.status, new.status, v_by, v_note);
  end if;
  return null;  -- AFTER trigger
end $$;

drop trigger if exists log_status_change on applications;
-- Note: plain "after update" (not "update of status") so that status changes
-- made by the BEFORE auto-status trigger are logged too.
create trigger log_status_change
  after insert or update on applications
  for each row execute function trg_log_status_change();


-- -----------------------------------------------------------------------------
-- 4. VIEWS
-- -----------------------------------------------------------------------------

-- Full view (includes PII) — used by HR when blind screening is OFF.
drop view if exists applications_full_view;
create view applications_full_view
with (security_invoker = true) as
select
  a.application_id,
  a.candidate_id,
  'CAND-' || upper(left(md5(a.candidate_id::text), 8)) as candidate_code,
  a.job_id,
  j.title               as job_title,
  d.name                as department,
  j.min_passing_score,
  c.full_name,
  c.email,
  c.phone,
  a.resume_path,
  a.status,
  a.ai_overall_score,
  a.ai_score_breakdown,
  a.extracted_skills,
  a.missing_skills,
  a.ai_summary,
  a.meets_threshold,
  a.applied_at,
  a.parsed_at,
  a.updated_at,
  s.start_time          as interview_start,
  s.end_time            as interview_end,
  i.full_name           as interviewer_name,
  isch.mode             as interview_mode,
  isch.meeting_link
from applications a
join candidates   c on c.candidate_id = a.candidate_id
join job_postings j on j.job_id = a.job_id
join departments  d on d.department_id = j.department_id
left join interview_schedules      isch on isch.application_id = a.application_id
left join interviewer_availability s    on s.slot_id = isch.slot_id
left join interviewers             i    on i.interviewer_id = s.interviewer_id;

-- Anonymized view — strips name, e-mail, phone and the resume link (which
-- contains PII). Candidates are identified by a stable pseudonymous code.
drop view if exists candidates_anonymized_view;
create view candidates_anonymized_view
with (security_invoker = true) as
select
  a.application_id,
  'CAND-' || upper(left(md5(a.candidate_id::text), 8)) as candidate_code,
  a.job_id,
  j.title               as job_title,
  d.name                as department,
  j.min_passing_score,
  a.status,
  a.ai_overall_score,
  a.ai_score_breakdown,
  a.extracted_skills,
  a.missing_skills,
  a.ai_summary,
  a.meets_threshold,
  a.applied_at,
  a.parsed_at,
  a.updated_at,
  s.start_time          as interview_start,
  s.end_time            as interview_end,
  i.full_name           as interviewer_name,
  isch.mode             as interview_mode,
  isch.meeting_link
from applications a
join job_postings j on j.job_id = a.job_id
join departments  d on d.department_id = j.department_id
left join interview_schedules      isch on isch.application_id = a.application_id
left join interviewer_availability s    on s.slot_id = isch.slot_id
left join interviewers             i    on i.interviewer_id = s.interviewer_id;


-- -----------------------------------------------------------------------------
-- 5. STORED PROCEDURES (called through supabase.rpc from Next.js / n8n)
--    Custom SQLSTATEs: HR404 not found, HR409 conflict, HR422 invalid input.
-- -----------------------------------------------------------------------------

-- 5a. Create a job + its skill rules atomically ---------------------------
--     p_skills: [{"skill_name":"React","weightage":40,"is_mandatory":true}, ...]
create or replace function create_job_posting(
  p_title              text,
  p_department_id      integer,
  p_description        text,
  p_location           text,
  p_employment_type    text,
  p_min_passing_score  numeric,
  p_skills             jsonb
) returns uuid
language plpgsql as $$
declare
  v_job_id uuid;
  v_total  numeric;
begin
  if jsonb_typeof(p_skills) <> 'array' or jsonb_array_length(p_skills) = 0 then
    raise exception 'At least one skill is required' using errcode = 'HR422';
  end if;

  select sum((x->>'weightage')::numeric) into v_total
  from jsonb_array_elements(p_skills) x;

  if v_total is null or v_total <> 100 then
    raise exception 'Skill weightages must total 100%% (got %)', v_total
      using errcode = 'HR422';
  end if;

  if not exists (select 1 from departments where department_id = p_department_id) then
    raise exception 'Department % does not exist', p_department_id using errcode = 'HR404';
  end if;

  insert into job_postings (title, department_id, description, location,
                            employment_type, min_passing_score)
  values (trim(p_title), p_department_id, coalesce(p_description, ''),
          coalesce(nullif(trim(p_location), ''), 'Remote'),
          p_employment_type, p_min_passing_score)
  returning job_id into v_job_id;

  insert into job_skills_weightage (job_id, skill_name, weightage, is_mandatory)
  select v_job_id,
         trim(x->>'skill_name'),
         (x->>'weightage')::numeric,
         coalesce((x->>'is_mandatory')::boolean, false)
  from jsonb_array_elements(p_skills) x;

  return v_job_id;
exception
  when unique_violation then
    raise exception 'Each skill may appear only once per job' using errcode = 'HR422';
end $$;

-- 5b. Record an HR decision (approve / reject, optional interview booking) -
--     Runs in one transaction: row locks prevent double-booking a slot.
create or replace function record_hr_decision(
  p_application_id  uuid,
  p_decision        text,               -- 'approve' | 'reject'
  p_slot_id         uuid default null,  -- required to schedule
  p_mode            interview_mode default 'online',
  p_meeting_link    text default null,
  p_notes           text default null,
  p_decided_by      text default 'hr'
) returns jsonb
language plpgsql as $$
declare
  v_app       applications%rowtype;
  v_slot      interviewer_availability%rowtype;
  v_sched_id  uuid;
begin
  if p_decision not in ('approve', 'reject') then
    raise exception 'Unknown decision "%"', p_decision using errcode = 'HR422';
  end if;
  if p_decision = 'reject' and p_slot_id is not null then
    raise exception 'A rejected application cannot be scheduled' using errcode = 'HR422';
  end if;

  select * into v_app from applications
  where application_id = p_application_id
  for update;

  if not found then
    raise exception 'Application % not found', p_application_id using errcode = 'HR404';
  end if;

  if v_app.status not in ('submitted', 'pending_hr', 'approved') then
    raise exception 'Application is already %', v_app.status using errcode = 'HR409';
  end if;

  perform set_config('app.changed_by', coalesce(nullif(p_decided_by, ''), 'hr'), true);
  perform set_config('app.status_note', coalesce(p_notes, ''), true);

  if p_decision = 'reject' then
    update applications set status = 'rejected' where application_id = p_application_id;
  else
    if v_app.status <> 'approved' then
      update applications set status = 'approved' where application_id = p_application_id;
    end if;

    if p_slot_id is not null then
      select * into v_slot from interviewer_availability
      where slot_id = p_slot_id
      for update;

      if not found then
        raise exception 'Interview slot not found' using errcode = 'HR404';
      end if;
      if v_slot.is_booked then
        raise exception 'This interview slot has just been booked — pick another' using errcode = 'HR409';
      end if;
      if v_slot.start_time <= now() then
        raise exception 'This interview slot is in the past' using errcode = 'HR422';
      end if;

      update interviewer_availability set is_booked = true where slot_id = p_slot_id;

      insert into interview_schedules (application_id, slot_id, mode, meeting_link, scheduled_by)
      values (p_application_id, p_slot_id, coalesce(p_mode, 'online'), p_meeting_link,
              coalesce(nullif(p_decided_by, ''), 'hr'))
      returning schedule_id into v_sched_id;

      perform set_config('app.status_note',
        format('Interview booked for %s', to_char(v_slot.start_time at time zone 'UTC', 'YYYY-MM-DD HH24:MI "UTC"')), true);
      update applications set status = 'scheduled' where application_id = p_application_id;
    end if;
  end if;

  -- Clear the context so later statements in this transaction aren't mislabelled.
  perform set_config('app.changed_by', '', true);
  perform set_config('app.status_note', '', true);

  -- Everything n8n needs to send the e-mail.
  return (
    select jsonb_build_object(
      'application_id',   v.application_id,
      'candidate_id',     v.candidate_id,
      'job_id',           v.job_id,
      'decision',         p_decision,
      'status',           v.status,
      'notes',            p_notes,
      'candidate',        jsonb_build_object('full_name', v.full_name, 'email', v.email, 'phone', v.phone),
      'job',              jsonb_build_object('title', v.job_title, 'department', v.department),
      'ai_overall_score', v.ai_overall_score,
      'interview', case when v_sched_id is null then null else jsonb_build_object(
          'schedule_id',      v_sched_id,
          'start_time',       v.interview_start,
          'end_time',         v.interview_end,
          'interviewer_name', v.interviewer_name,
          'interviewer_email',(select email from interviewers where interviewer_id = v_slot.interviewer_id),
          'mode',             v.interview_mode,
          'meeting_link',     v.meeting_link) end
    )
    from applications_full_view v
    where v.application_id = p_application_id
  );
end $$;

-- 5c. Endpoint for n8n to write AI screening results ----------------------
--     The auto-status trigger (3c) takes it from here.
create or replace function submit_ai_screening(
  p_application_id    uuid,
  p_overall_score     numeric,
  p_score_breakdown   jsonb,
  p_extracted_skills  jsonb,
  p_missing_skills    jsonb default '[]'::jsonb,
  p_summary           text default null
) returns application_status
language plpgsql as $$
declare
  v_status application_status;
begin
  update applications set
    ai_score_breakdown = p_score_breakdown,
    extracted_skills   = coalesce(p_extracted_skills, '[]'::jsonb),
    missing_skills     = coalesce(p_missing_skills, '[]'::jsonb),
    ai_summary         = p_summary,
    ai_overall_score   = p_overall_score,
    parsed_at          = now()
  where application_id = p_application_id
  returning status into v_status;

  if not found then
    raise exception 'Application % not found', p_application_id using errcode = 'HR404';
  end if;

  perform set_config('app.changed_by', '', true);
  perform set_config('app.status_note', '', true);
  return v_status;
end $$;


-- -----------------------------------------------------------------------------
-- 6. ROW LEVEL SECURITY & GRANTS
--    The Next.js server uses the service-role key (bypasses RLS). The public
--    anon key may only read OPEN jobs, their skills, and departments.
-- -----------------------------------------------------------------------------
alter table departments                enable row level security;
alter table job_postings               enable row level security;
alter table job_skills_weightage       enable row level security;
alter table candidates                 enable row level security;
alter table applications               enable row level security;
alter table application_status_history enable row level security;
alter table interviewers               enable row level security;
alter table interviewer_availability   enable row level security;
alter table interview_schedules        enable row level security;

drop policy if exists "public read departments" on departments;
create policy "public read departments" on departments
  for select to anon, authenticated using (true);

drop policy if exists "public read open jobs" on job_postings;
create policy "public read open jobs" on job_postings
  for select to anon, authenticated using (status = 'open');

drop policy if exists "public read skills of open jobs" on job_skills_weightage;
create policy "public read skills of open jobs" on job_skills_weightage
  for select to anon, authenticated
  using (exists (select 1 from job_postings j
                 where j.job_id = job_skills_weightage.job_id and j.status = 'open'));

-- Views & procedures are server-side only.
revoke all on applications_full_view, candidates_anonymized_view from anon, authenticated;
grant select on applications_full_view, candidates_anonymized_view to service_role;

revoke execute on function create_job_posting(text, integer, text, text, text, numeric, jsonb)
  from public, anon, authenticated;
revoke execute on function record_hr_decision(uuid, text, uuid, interview_mode, text, text, text)
  from public, anon, authenticated;
revoke execute on function submit_ai_screening(uuid, numeric, jsonb, jsonb, jsonb, text)
  from public, anon, authenticated;
grant execute on function create_job_posting(text, integer, text, text, text, numeric, jsonb) to service_role;
grant execute on function record_hr_decision(uuid, text, uuid, interview_mode, text, text, text) to service_role;
grant execute on function submit_ai_screening(uuid, numeric, jsonb, jsonb, jsonb, text) to service_role;


-- -----------------------------------------------------------------------------
-- 7. STORAGE — private bucket for PDF resumes (max 5 MB)
-- -----------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('resumes', 'resumes', false, 5242880, array['application/pdf'])
on conflict (id) do nothing;


-- -----------------------------------------------------------------------------
-- 8. SEED DATA (safe to re-run)
-- -----------------------------------------------------------------------------
insert into departments (name) values
  ('Engineering'), ('Data & Analytics'), ('Design'),
  ('Marketing'), ('Human Resources'), ('Finance')
on conflict (name) do nothing;

insert into interviewers (full_name, email, department_id)
select v.full_name, v.email, d.department_id
from (values
  ('Ayesha Khan',   'ayesha.khan@example.com',   'Engineering'),
  ('Bilal Ahmed',   'bilal.ahmed@example.com',   'Engineering'),
  ('Sara Malik',    'sara.malik@example.com',    'Data & Analytics'),
  ('Omar Farooq',   'omar.farooq@example.com',   'Design'),
  ('Hina Raza',     'hina.raza@example.com',     'Marketing'),
  ('Usman Tariq',   'usman.tariq@example.com',   'Human Resources')
) as v(full_name, email, dept)
join departments d on d.name = v.dept
on conflict (email) do nothing;

-- Two 45-minute slots (10:00 and 15:00 UTC) per interviewer for the next
-- 14 weekdays.
insert into interviewer_availability (interviewer_id, start_time, end_time)
select i.interviewer_id, t.start_time, t.start_time + interval '45 minutes'
from interviewers i
cross join lateral (
  select (day::date + hour) at time zone 'UTC' as start_time
  from generate_series(current_date + 1, current_date + 20, interval '1 day') as day
  cross join (values (time '10:00'), (time '15:00')) as h(hour)
  where extract(isodow from day) < 6
) t
on conflict (interviewer_id, start_time) do nothing;

-- Sample jobs (only when the table is empty).
do $$
begin
  if not exists (select 1 from job_postings) then
    perform create_job_posting(
      'Full-Stack Developer',
      (select department_id from departments where name = 'Engineering'),
      'Build and maintain our Next.js + PostgreSQL recruitment platform.',
      'Lahore / Hybrid', 'Full-time', 70,
      '[{"skill_name":"TypeScript","weightage":30,"is_mandatory":true},
        {"skill_name":"React","weightage":25,"is_mandatory":true},
        {"skill_name":"PostgreSQL","weightage":25,"is_mandatory":false},
        {"skill_name":"Docker","weightage":20,"is_mandatory":false}]'::jsonb);

    perform create_job_posting(
      'Data Analyst',
      (select department_id from departments where name = 'Data & Analytics'),
      'Turn hiring and product data into decisions.',
      'Remote', 'Full-time', 65,
      '[{"skill_name":"SQL","weightage":40,"is_mandatory":true},
        {"skill_name":"Python","weightage":30,"is_mandatory":false},
        {"skill_name":"Power BI","weightage":30,"is_mandatory":false}]'::jsonb);
  end if;
end $$;
