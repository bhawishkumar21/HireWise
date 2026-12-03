-- =============================================================================
--  HireWise — Migration 0006: Phase 6 (interview management)
--
--  Run ONCE in the Supabase SQL Editor, after 0005.
--
--  The first statement (new enum value) runs on its own; everything after
--  BEGIN is a single transaction.
--
--  What it does
--    1. Interviewer role: user_role gains 'interviewer'; the Phase 1
--       interviewers table gains an account link, designation and status
--    2. interviews (multi-round, panel interviews) replaces the Phase 1
--       one-slot interview_schedules table — existing bookings are migrated
--    3. interview_assignments, interview_feedback, interview_history,
--       interview_decisions and interview_events (outbox for Phase 7)
--    4. Business functions — the ONLY supported write paths:
--         schedule_interview, update_interview (edit / reschedule),
--         cancel_interview, complete_interview, record_interview_decision,
--         submit_interview_feedback (interviewer), claim_interviewer_account
--       Pipeline stages change through Phase 5's change_application_status().
--    5. Read models (HR, interviewer and candidate views) and dashboard
--       counters; legacy views recreated on top of interviews
--    6. Row Level Security and grants
--
--  Time zones: every interview stores its instant in UTC (timestamptz) plus
--  the IANA time zone it was scheduled in (interviews.timezone). The app shows
--  times in that zone; nothing depends on the database server's zone.
--
--  Custom SQLSTATEs: HR401/403/404/409/422 as in earlier migrations.
-- =============================================================================

-- Must commit before the value can be used; it is only referenced inside
-- PL/pgSQL bodies below, which are not evaluated at creation time.
alter type user_role add value if not exists 'interviewer';

begin;

-- -----------------------------------------------------------------------------
-- 1. INTERVIEWERS (extends the Phase 1 table)
-- -----------------------------------------------------------------------------
alter table interviewers
  add column if not exists profile_id  uuid unique references profiles (id) on delete set null,
  add column if not exists designation text not null default '',
  add column if not exists is_active   boolean not null default true,
  add column if not exists created_by  uuid references profiles (id) on delete set null,
  add column if not exists updated_at  timestamptz not null default now();

alter table interviewers
  add constraint chk_interviewer_name        check (length(btrim(full_name)) between 2 and 120),
  add constraint chk_interviewer_email       check (email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' and length(email) <= 254),
  add constraint chk_interviewer_designation check (length(designation) <= 120);

create index if not exists idx_interviewers_active on interviewers (is_active, full_name);

drop trigger if exists set_updated_at on interviewers;
create trigger set_updated_at before update on interviewers
  for each row execute function trg_set_updated_at();

-- The signed-in user's active interviewer id (null otherwise).
create or replace function current_interviewer_id()
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select interviewer_id from public.interviewers where profile_id = auth.uid() and is_active;
$$;

-- Links the signed-in account to the interviewer record HR created for its
-- (confirmed) e-mail address. Plain accounts become 'interviewer' accounts;
-- HR/admin accounts keep their role and can interview as well.
create or replace function claim_interviewer_account()
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid       uuid := auth.uid();
  v_email     text;
  v_confirmed timestamptz;
  v_id        uuid;
  v_active    boolean;
  v_role      text;
begin
  if v_uid is null then
    raise exception 'Sign in required' using errcode = 'HR401';
  end if;

  select interviewer_id, is_active into v_id, v_active from public.interviewers where profile_id = v_uid;
  if v_id is not null then
    if not v_active then
      raise exception 'Your interviewer access has been deactivated. Contact HR if this is a mistake.' using errcode = 'HR403';
    end if;
    return v_id;
  end if;

  select lower(u.email), u.email_confirmed_at into v_email, v_confirmed from auth.users u where u.id = v_uid;
  if v_confirmed is null then
    raise exception 'Confirm your email address before using the interviewer workspace.' using errcode = 'HR403';
  end if;

  update public.interviewers set profile_id = v_uid
  where email = v_email and profile_id is null and is_active
  returning interviewer_id into v_id;
  if v_id is null then
    raise exception 'This account is not registered as an interviewer. Ask HR to add you.' using errcode = 'HR403';
  end if;

  select role::text into v_role from public.profiles where id = v_uid;
  if v_role = 'candidate' then
    if exists (select 1 from public.candidates where user_id = v_uid) then
      raise exception 'This email belongs to a candidate account. Use a separate work account for interviewing.' using errcode = 'HR409';
    end if;
    update public.profiles set role = 'interviewer' where id = v_uid;
  end if;
  return v_id;
end $$;


-- -----------------------------------------------------------------------------
-- 2. INTERVIEWS
-- -----------------------------------------------------------------------------
create table if not exists interviews (
  interview_id         uuid primary key default gen_random_uuid(),
  -- Candidate and job come from the application (no duplicated columns).
  application_id       uuid not null references applications (application_id) on delete restrict,
  round_number         smallint not null check (round_number between 1 and 50),
  round_name           text not null check (length(btrim(round_name)) between 2 and 80),
  interview_type       interview_mode not null default 'online',
  starts_at            timestamptz not null,
  ends_at              timestamptz not null,
  timezone             text not null default 'UTC' check (length(timezone) between 1 and 64),
  meeting_link         text check (meeting_link is null or length(meeting_link) <= 500),
  location             text check (location is null or length(location) <= 300),
  -- Shown to the candidate and the interviewers.
  instructions         text not null default '' check (length(instructions) <= 4000),
  -- HR only: never exposed to candidates or interviewers.
  hr_notes             text not null default '' check (length(hr_notes) <= 4000),
  status               interview_status not null default 'scheduled',
  cancellation_reason  text check (cancellation_reason is null or length(cancellation_reason) <= 2000),
  cancelled_at         timestamptz,
  cancelled_by         uuid references profiles (id) on delete set null,
  completed_at         timestamptz,
  completed_by         uuid references profiles (id) on delete set null,
  created_by           uuid references profiles (id) on delete set null,
  updated_by           uuid references profiles (id) on delete set null,
  created_at           timestamptz not null default now(),
  updated_at           timestamptz not null default now(),
  constraint chk_interview_time_order check (ends_at > starts_at),
  constraint chk_interview_duration   check (ends_at - starts_at <= interval '12 hours'),
  constraint chk_interview_cancelled  check ((status = 'cancelled') = (cancelled_at is not null)
                                             and (status <> 'cancelled' or cancellation_reason is not null)),
  constraint chk_interview_completed  check (status <> 'completed' or completed_at is not null)
);
create index if not exists idx_interviews_application on interviews (application_id, starts_at);
create index if not exists idx_interviews_starts      on interviews (starts_at);
create index if not exists idx_interviews_status      on interviews (status, starts_at);
-- No accidental double booking of the same round while it is still scheduled.
create unique index if not exists uq_interview_scheduled_round
  on interviews (application_id, lower(btrim(round_name))) where status = 'scheduled';

drop trigger if exists set_updated_at on interviews;
create trigger set_updated_at before update on interviews
  for each row execute function trg_set_updated_at();

create table if not exists interview_assignments (
  assignment_id   uuid primary key default gen_random_uuid(),
  interview_id    uuid not null references interviews (interview_id) on delete cascade,
  interviewer_id  uuid not null references interviewers (interviewer_id) on delete restrict,
  assigned_by     uuid references profiles (id) on delete set null,
  assigned_at     timestamptz not null default now(),
  constraint uq_interview_assignment unique (interview_id, interviewer_id)
);
create index if not exists idx_assignments_interviewer on interview_assignments (interviewer_id);

do $$ begin
  create type interview_recommendation as enum ('strongly_recommended', 'recommended', 'neutral', 'not_recommended');
exception when duplicate_object then null; end $$;

create table if not exists interview_feedback (
  feedback_id                 uuid primary key default gen_random_uuid(),
  interview_id                uuid not null references interviews (interview_id) on delete restrict,
  interviewer_id              uuid not null references interviewers (interviewer_id) on delete restrict,
  technical_knowledge_rating  smallint not null check (technical_knowledge_rating between 1 and 5),
  communication_rating        smallint not null check (communication_rating between 1 and 5),
  problem_solving_rating      smallint not null check (problem_solving_rating between 1 and 5),
  experience_rating           smallint not null check (experience_rating between 1 and 5),
  overall_rating              smallint not null check (overall_rating between 1 and 5),
  strengths                   text not null default '' check (length(strengths) <= 4000),
  improvement_areas           text not null default '' check (length(improvement_areas) <= 4000),
  comments                    text not null default '' check (length(comments) <= 4000),
  recommendation              interview_recommendation not null,
  submitted_at                timestamptz not null default now(),
  updated_at                  timestamptz not null default now(),
  constraint uq_feedback_per_interviewer unique (interview_id, interviewer_id)
);
create index if not exists idx_feedback_interviewer on interview_feedback (interviewer_id);

drop trigger if exists set_updated_at on interview_feedback;
create trigger set_updated_at before update on interview_feedback
  for each row execute function trg_set_updated_at();

create table if not exists interview_history (
  history_id         bigint generated always as identity primary key,
  interview_id       uuid not null references interviews (interview_id) on delete restrict,
  action             text not null check (action in ('scheduled', 'updated', 'rescheduled', 'cancelled', 'completed',
                                                      'feedback_submitted', 'feedback_updated', 'decision_recorded')),
  previous_values    jsonb,
  updated_values     jsonb,
  reason             text check (reason is null or length(reason) <= 2000),
  performed_by       uuid references profiles (id) on delete set null,
  performed_by_name  text not null,          -- snapshot, survives account removal
  created_at         timestamptz not null default now()
);
create index if not exists idx_interview_history_interview on interview_history (interview_id, created_at);
create index if not exists idx_interview_history_recent    on interview_history (created_at desc);

-- Decisions that do not change the stage (next round, keep under review)
-- are not visible in application_status_history, so they are recorded here.
do $$ begin
  create type interview_decision as enum ('next_round', 'selected', 'rejected', 'on_hold');
exception when duplicate_object then null; end $$;

create table if not exists interview_decisions (
  decision_id      uuid primary key default gen_random_uuid(),
  application_id   uuid not null references applications (application_id) on delete restrict,
  interview_id     uuid references interviews (interview_id) on delete restrict,
  decision         interview_decision not null,
  decision_reason  text not null default '' check (length(decision_reason) <= 2000),
  previous_status  application_status not null,
  new_status       application_status not null,
  decided_by       uuid references profiles (id) on delete set null,
  decided_by_name  text not null,
  decided_at       timestamptz not null default now()
);
create index if not exists idx_decisions_application on interview_decisions (application_id, decided_at desc);

-- Transactional outbox: written in the same transaction as the change, read
-- by the Phase 7 notification workflow (which sets processed_at). Nothing
-- in Phase 6 sends e-mail.
create table if not exists interview_events (
  event_id          bigint generated always as identity primary key,
  event_type        text not null check (event_type in ('interview_scheduled', 'interview_rescheduled', 'interview_cancelled',
                                                        'interview_completed', 'interview_decision_updated')),
  interview_id      uuid not null references interviews (interview_id) on delete restrict,
  application_id    uuid not null references applications (application_id) on delete restrict,
  payload           jsonb not null default '{}'::jsonb,
  created_at        timestamptz not null default now(),
  processed_at      timestamptz,
  processing_error  text
);
create index if not exists idx_interview_events_pending on interview_events (created_at) where processed_at is null;

-- Records are kept: interviews are cancelled, never deleted.
create or replace function trg_interview_no_delete()
returns trigger language plpgsql set search_path = public as $$
begin
  raise exception 'Interview records are kept for the hiring record and cannot be deleted — cancel the interview instead'
    using errcode = 'HR409';
end $$;

create or replace function trg_record_immutable()
returns trigger language plpgsql set search_path = public as $$
begin
  raise exception 'This record is part of the audit trail and cannot be changed or deleted' using errcode = 'HR409';
end $$;

drop trigger if exists interview_no_delete on interviews;
create trigger interview_no_delete before delete on interviews
  for each row execute function trg_interview_no_delete();
drop trigger if exists feedback_no_delete on interview_feedback;
create trigger feedback_no_delete before delete on interview_feedback
  for each row execute function trg_interview_no_delete();
drop trigger if exists interview_history_immutable on interview_history;
create trigger interview_history_immutable before update or delete on interview_history
  for each row execute function trg_record_immutable();
drop trigger if exists interview_decisions_immutable on interview_decisions;
create trigger interview_decisions_immutable before update or delete on interview_decisions
  for each row execute function trg_record_immutable();


-- -----------------------------------------------------------------------------
-- 3. MIGRATE PHASE 1 BOOKINGS, RETIRE interview_schedules
-- -----------------------------------------------------------------------------
insert into interviews (interview_id, application_id, round_number, round_name, interview_type, starts_at, ends_at, timezone,
                        meeting_link, status, cancellation_reason, cancelled_at, completed_at, created_at, updated_at)
select s.schedule_id, s.application_id, 1, 'Initial Screening Interview', s.mode, av.start_time, av.end_time, 'UTC',
       s.meeting_link, s.status,
       case when s.status = 'cancelled' then 'Cancelled before interview management was introduced (no reason recorded)' end,
       case when s.status = 'cancelled' then s.created_at end,
       case when s.status = 'completed' then av.end_time end,
       s.created_at, s.created_at
from interview_schedules s
join interviewer_availability av on av.slot_id = s.slot_id
on conflict (interview_id) do nothing;

insert into interview_assignments (interview_id, interviewer_id, assigned_at)
select s.schedule_id, av.interviewer_id, s.created_at
from interview_schedules s
join interviewer_availability av on av.slot_id = s.slot_id
on conflict (interview_id, interviewer_id) do nothing;

insert into interview_history (interview_id, action, updated_values, reason, performed_by_name, created_at)
select s.schedule_id, 'scheduled',
       jsonb_build_object('round_name', 'Initial Screening Interview', 'starts_at', av.start_time, 'ends_at', av.end_time,
                          'interview_type', s.mode, 'meeting_link', s.meeting_link),
       'Migrated from the original interview booking', coalesce(nullif(s.scheduled_by, ''), 'hr'), s.created_at
from interview_schedules s
join interviewer_availability av on av.slot_id = s.slot_id;

-- Dependent views are recreated in section 5.
drop view if exists applications_full_view;
drop view if exists candidates_anonymized_view;
drop table if exists interview_schedules;
-- interviewer_availability stays (Phase 1 seed data); the scheduler no
-- longer uses fixed slots — conflicts are checked against real interviews.


-- -----------------------------------------------------------------------------
-- 4. BUSINESS FUNCTIONS
--    The Next.js server verifies the HR session, then calls these as
--    service_role with the verified user as p_actor.
-- -----------------------------------------------------------------------------

create or replace function interview_require_hr(p_actor uuid)
returns profiles
language plpgsql stable set search_path = public as $$
declare
  v profiles%rowtype;
begin
  select * into v from profiles where id = p_actor;
  if not found or v.role::text not in ('hr', 'admin') then
    raise exception 'Only HR users can manage interviews' using errcode = 'HR403';
  end if;
  return v;
end $$;

create or replace function interview_validate(
  p_round_name text, p_type interview_mode, p_starts_at timestamptz, p_ends_at timestamptz, p_timezone text,
  p_meeting_link text, p_location text, p_instructions text, p_hr_notes text
) returns void
language plpgsql stable set search_path = public as $$
begin
  if p_round_name is null or length(btrim(p_round_name)) not between 2 and 80 then
    raise exception 'Give the interview round a name (2–80 characters)' using errcode = 'HR422';
  end if;
  if p_type is null or p_type::text not in ('online', 'onsite') then
    raise exception 'Choose an online or on-site interview' using errcode = 'HR422';
  end if;
  if p_starts_at is null or p_ends_at is null then
    raise exception 'Choose the interview date, start time and end time' using errcode = 'HR422';
  end if;
  if p_ends_at <= p_starts_at then
    raise exception 'The end time must be later than the start time' using errcode = 'HR422';
  end if;
  if p_ends_at - p_starts_at < interval '10 minutes' then
    raise exception 'An interview must last at least 10 minutes' using errcode = 'HR422';
  end if;
  if p_ends_at - p_starts_at > interval '8 hours' then
    raise exception 'An interview can last at most 8 hours' using errcode = 'HR422';
  end if;
  if p_timezone is null or not exists (select 1 from pg_timezone_names where name = p_timezone) then
    raise exception 'Choose a valid time zone' using errcode = 'HR422';
  end if;
  if p_type::text = 'online' and (p_meeting_link is null or p_meeting_link !~* '^https?://[^\s]+$' or length(p_meeting_link) > 500) then
    raise exception 'Online interviews need a meeting link starting with https://' using errcode = 'HR422';
  end if;
  if p_type::text = 'onsite' and (p_location is null or length(btrim(p_location)) not between 3 and 300) then
    raise exception 'On-site interviews need an office location' using errcode = 'HR422';
  end if;
  if length(coalesce(p_instructions, '')) > 4000 or length(coalesce(p_hr_notes, '')) > 4000 then
    raise exception 'Instructions and notes must be 4,000 characters or fewer' using errcode = 'HR422';
  end if;
end $$;

-- Distinct, sorted, active interviewer ids (1–10).
create or replace function interview_check_interviewers(p_ids uuid[])
returns uuid[]
language plpgsql stable set search_path = public as $$
declare
  v uuid[];
begin
  select coalesce(array_agg(distinct x order by x), '{}') into v from unnest(coalesce(p_ids, '{}'::uuid[])) as x where x is not null;
  if cardinality(v) = 0 then
    raise exception 'Assign at least one interviewer' using errcode = 'HR422';
  end if;
  if cardinality(v) > 10 then
    raise exception 'Assign at most 10 interviewers' using errcode = 'HR422';
  end if;
  if (select count(*) from interviewers where interviewer_id = any (v) and is_active) <> cardinality(v) then
    raise exception 'One of the selected interviewers is inactive or no longer exists' using errcode = 'HR422';
  end if;
  return v;
end $$;

-- Overlapping scheduled interviews for the given interviewers, and for the
-- application's candidate. Touching intervals (10:00–11:00, 11:00–12:00) do
-- not overlap.
create or replace function interview_conflicts(
  p_interviewer_ids uuid[], p_starts_at timestamptz, p_ends_at timestamptz,
  p_application_id uuid default null, p_exclude_interview uuid default null
) returns table (
  kind text, interviewer_id uuid, interviewer_name text, interview_id uuid,
  candidate_name text, job_title text, round_name text, starts_at timestamptz, ends_at timestamptz, timezone text
)
language sql stable set search_path = public as $$
  select 'interviewer', i.interviewer_id, i.full_name, iv.interview_id, c.full_name, j.title, iv.round_name, iv.starts_at, iv.ends_at, iv.timezone
  from interviews iv
  join interview_assignments ia on ia.interview_id = iv.interview_id
  join interviewers i          on i.interviewer_id = ia.interviewer_id
  join applications a          on a.application_id = iv.application_id
  join candidates c            on c.candidate_id = a.candidate_id
  join jobs j                  on j.job_id = a.job_id
  where iv.status = 'scheduled'
    and ia.interviewer_id = any (coalesce(p_interviewer_ids, '{}'::uuid[]))
    and iv.starts_at < p_ends_at and iv.ends_at > p_starts_at
    and (p_exclude_interview is null or iv.interview_id <> p_exclude_interview)
  union all
  select 'candidate', null, null, iv.interview_id, c.full_name, j.title, iv.round_name, iv.starts_at, iv.ends_at, iv.timezone
  from interviews iv
  join applications a on a.application_id = iv.application_id
  join candidates c   on c.candidate_id = a.candidate_id
  join jobs j         on j.job_id = a.job_id
  where p_application_id is not null
    and iv.status = 'scheduled'
    and a.candidate_id = (select x.candidate_id from applications x where x.application_id = p_application_id)
    and iv.starts_at < p_ends_at and iv.ends_at > p_starts_at
    and (p_exclude_interview is null or iv.interview_id <> p_exclude_interview)
  order by 8, 1;
$$;

create or replace function interview_snapshot(p_interview_id uuid)
returns jsonb
language sql stable set search_path = public as $$
  select jsonb_build_object(
    'round_number', iv.round_number, 'round_name', iv.round_name, 'interview_type', iv.interview_type,
    'starts_at', iv.starts_at, 'ends_at', iv.ends_at, 'timezone', iv.timezone,
    'meeting_link', iv.meeting_link, 'location', iv.location, 'instructions', iv.instructions, 'hr_notes', iv.hr_notes,
    'status', iv.status,
    'interviewers', coalesce((
      select jsonb_agg(jsonb_build_object('interviewer_id', i.interviewer_id, 'full_name', i.full_name) order by i.full_name)
      from interview_assignments ia join interviewers i on i.interviewer_id = ia.interviewer_id
      where ia.interview_id = iv.interview_id), '[]'::jsonb))
  from interviews iv where iv.interview_id = p_interview_id;
$$;

-- Outbox row for Phase 7. The payload has what a notification needs and no
-- HR notes, feedback or rejection reasons.
create or replace function interview_emit(p_type text, p_interview_id uuid, p_extra jsonb default '{}'::jsonb)
returns void
language sql set search_path = public as $$
  insert into interview_events (event_type, interview_id, application_id, payload)
  select p_type, iv.interview_id, iv.application_id,
         (interview_snapshot(iv.interview_id) - 'hr_notes')
         || jsonb_build_object(
              'candidate', jsonb_build_object('candidate_id', c.candidate_id, 'full_name', c.full_name, 'email', c.email),
              'job', jsonb_build_object('job_id', j.job_id, 'title', j.title),
              'interviewer_emails', coalesce((select jsonb_agg(i.email order by i.email)
                                              from interview_assignments ia join interviewers i on i.interviewer_id = ia.interviewer_id
                                              where ia.interview_id = iv.interview_id), '[]'::jsonb))
         || coalesce(p_extra, '{}'::jsonb)
  from interviews iv
  join applications a on a.application_id = iv.application_id
  join candidates c   on c.candidate_id = a.candidate_id
  join jobs j         on j.job_id = a.job_id
  where iv.interview_id = p_interview_id;
$$;

create or replace function interview_when(p_starts_at timestamptz, p_timezone text)
returns text language sql stable set search_path = public as $$
  select to_char(p_starts_at at time zone p_timezone, 'DD Mon YYYY, HH24:MI') || ' (' || p_timezone || ')';
$$;

-- Serialises bookings that touch the same interviewers or candidate.
create or replace function interview_lock(p_interviewer_ids uuid[], p_candidate_id uuid)
returns void language plpgsql set search_path = public as $$
declare
  x uuid;
begin
  foreach x in array (select coalesce(array_agg(y order by y), '{}') from unnest(p_interviewer_ids) y) loop
    perform pg_advisory_xact_lock(hashtextextended('hirewise:interviewer:' || x::text, 0));
  end loop;
  perform pg_advisory_xact_lock(hashtextextended('hirewise:candidate:' || p_candidate_id::text, 0));
end $$;

-- Raises HR409 with the conflicts as JSON in DETAIL (hint = interview_conflict).
create or replace function interview_assert_no_conflicts(
  p_ids uuid[], p_starts_at timestamptz, p_ends_at timestamptz, p_application_id uuid, p_exclude uuid, p_allow boolean
) returns jsonb language plpgsql set search_path = public as $$
declare
  v jsonb;
begin
  select coalesce(jsonb_agg(to_jsonb(c)), '[]'::jsonb) into v
  from interview_conflicts(p_ids, p_starts_at, p_ends_at, p_application_id, p_exclude) c;
  if jsonb_array_length(v) > 0 and not coalesce(p_allow, false) then
    raise exception 'This time overlaps with other scheduled interviews'
      using errcode = 'HR409', detail = v::text, hint = 'interview_conflict';
  end if;
  return v;
end $$;

-- After a cancellation or completion: keep the pipeline stage in line with
-- the application's interviews (only while it is "Interview scheduled").
create or replace function interview_sync_application(p_application_id uuid, p_actor uuid, p_note text)
returns application_status
language plpgsql set search_path = public as $$
declare
  v_status application_status;
  v_target application_status;
begin
  select status into v_status from applications where application_id = p_application_id for update;
  if v_status <> 'interview_scheduled'
     or exists (select 1 from interviews where application_id = p_application_id and status = 'scheduled') then
    return v_status;
  end if;
  v_target := case when exists (select 1 from interviews where application_id = p_application_id and status = 'completed')
                   then 'interview_completed' else 'shortlisted' end;
  perform change_application_status(p_application_id, v_target, p_actor, p_note);
  return v_target;
end $$;

-- 4a. Schedule ------------------------------------------------------------------
create or replace function schedule_interview(
  p_actor            uuid,
  p_application_id   uuid,
  p_round_name       text,
  p_interview_type   interview_mode,
  p_starts_at        timestamptz,
  p_ends_at          timestamptz,
  p_timezone         text,
  p_meeting_link     text,
  p_location         text,
  p_instructions     text,
  p_hr_notes         text,
  p_interviewer_ids  uuid[],
  p_allow_conflicts  boolean default false
) returns jsonb
language plpgsql set search_path = public as $$
declare
  v_actor     profiles%rowtype;
  v_app       applications%rowtype;
  v_ids       uuid[];
  v_round     smallint;
  v_id        uuid;
  v_conflicts jsonb;
  v_link      text := case when p_interview_type::text = 'online' then nullif(btrim(p_meeting_link), '') end;
  v_location  text := case when p_interview_type::text = 'onsite' then nullif(btrim(p_location), '') end;
begin
  v_actor := interview_require_hr(p_actor);

  select * into v_app from applications where application_id = p_application_id for update;
  if not found then
    raise exception 'Application not found' using errcode = 'HR404';
  end if;
  if v_app.status::text not in ('shortlisted', 'interview_scheduled', 'interview_completed') then
    raise exception 'Only shortlisted applications, or ones already in the interview stage, can be scheduled (this one is %)',
      replace(v_app.status::text, '_', ' ') using errcode = 'HR422';
  end if;

  perform interview_validate(p_round_name, p_interview_type, p_starts_at, p_ends_at, p_timezone, v_link, v_location, p_instructions, p_hr_notes);
  if p_starts_at <= now() then
    raise exception 'The interview must start in the future' using errcode = 'HR422';
  end if;
  v_ids := interview_check_interviewers(p_interviewer_ids);

  perform interview_lock(v_ids, v_app.candidate_id);

  if exists (select 1 from interviews where application_id = p_application_id and status = 'scheduled'
             and lower(btrim(round_name)) = lower(btrim(p_round_name))) then
    raise exception 'A "%" is already scheduled for this application. Reschedule it instead of booking it twice.', btrim(p_round_name)
      using errcode = 'HR409';
  end if;

  v_conflicts := interview_assert_no_conflicts(v_ids, p_starts_at, p_ends_at, p_application_id, null, p_allow_conflicts);

  select coalesce(max(round_number), 0) + 1 into v_round
  from interviews where application_id = p_application_id and status <> 'cancelled';

  insert into interviews (application_id, round_number, round_name, interview_type, starts_at, ends_at, timezone,
                          meeting_link, location, instructions, hr_notes, created_by, updated_by)
  values (p_application_id, v_round, btrim(p_round_name), p_interview_type, p_starts_at, p_ends_at, p_timezone,
          v_link, v_location, coalesce(btrim(p_instructions), ''), coalesce(btrim(p_hr_notes), ''), p_actor, p_actor)
  returning interview_id into v_id;

  insert into interview_assignments (interview_id, interviewer_id, assigned_by)
  select v_id, x, p_actor from unnest(v_ids) as x;

  insert into interview_history (interview_id, action, updated_values, reason, performed_by, performed_by_name)
  values (v_id, 'scheduled', interview_snapshot(v_id),
          case when jsonb_array_length(v_conflicts) > 0 then 'Scheduled despite ' || jsonb_array_length(v_conflicts) || ' overlapping interview(s)' end,
          p_actor, coalesce(nullif(v_actor.full_name, ''), v_actor.email));

  if v_app.status <> 'interview_scheduled' then
    perform change_application_status(p_application_id, 'interview_scheduled', p_actor,
      format('%s scheduled for %s', btrim(p_round_name), interview_when(p_starts_at, p_timezone)));
  end if;

  perform interview_emit('interview_scheduled', v_id);
  return jsonb_build_object('interview_id', v_id, 'round_number', v_round, 'conflicts_overridden', jsonb_array_length(v_conflicts));
end $$;

-- 4b. Edit / reschedule -----------------------------------------------------------
-- 'rescheduled' when the time, format, link, location or panel changes (needs
-- a reason); 'updated' for round name, instructions and notes only.
create or replace function update_interview(
  p_actor            uuid,
  p_interview_id     uuid,
  p_round_name       text,
  p_interview_type   interview_mode,
  p_starts_at        timestamptz,
  p_ends_at          timestamptz,
  p_timezone         text,
  p_meeting_link     text,
  p_location         text,
  p_instructions     text,
  p_hr_notes         text,
  p_interviewer_ids  uuid[],
  p_reason           text default null,
  p_allow_conflicts  boolean default false
) returns jsonb
language plpgsql set search_path = public as $$
declare
  v_actor      profiles%rowtype;
  v_iv         interviews%rowtype;
  v_app        applications%rowtype;
  v_ids        uuid[];
  v_old_ids    uuid[];
  v_before     jsonb;
  v_conflicts  jsonb := '[]'::jsonb;
  v_time       boolean;
  v_logistics  boolean;
  v_panel      boolean;
  v_action     text;
  v_reason     text := nullif(btrim(coalesce(p_reason, '')), '');
  v_link       text := case when p_interview_type::text = 'online' then nullif(btrim(p_meeting_link), '') end;
  v_location   text := case when p_interview_type::text = 'onsite' then nullif(btrim(p_location), '') end;
begin
  v_actor := interview_require_hr(p_actor);

  select * into v_iv from interviews where interview_id = p_interview_id for update;
  if not found then
    raise exception 'Interview not found' using errcode = 'HR404';
  end if;
  if v_iv.status <> 'scheduled' then
    raise exception 'Only scheduled interviews can be edited (this one is %)', v_iv.status using errcode = 'HR409';
  end if;
  select * into v_app from applications where application_id = v_iv.application_id;

  perform interview_validate(p_round_name, p_interview_type, p_starts_at, p_ends_at, p_timezone, v_link, v_location, p_instructions, p_hr_notes);
  v_ids := interview_check_interviewers(p_interviewer_ids);
  select coalesce(array_agg(interviewer_id order by interviewer_id), '{}') into v_old_ids
  from interview_assignments where interview_id = p_interview_id;

  v_time      := p_starts_at <> v_iv.starts_at or p_ends_at <> v_iv.ends_at or p_timezone <> v_iv.timezone;
  v_panel     := v_ids <> v_old_ids;
  v_logistics := v_time or v_panel or p_interview_type <> v_iv.interview_type
                 or v_link is distinct from v_iv.meeting_link or v_location is distinct from v_iv.location;
  v_action    := case when v_logistics then 'rescheduled' else 'updated' end;

  if v_time and p_starts_at <= now() then
    raise exception 'The new start time must be in the future' using errcode = 'HR422';
  end if;
  if v_logistics and (v_reason is null or length(v_reason) < 5) then
    raise exception 'Give a reason for rescheduling (at least 5 characters)' using errcode = 'HR422';
  end if;
  if length(coalesce(v_reason, '')) > 2000 then
    raise exception 'Keep the reason under 2,000 characters' using errcode = 'HR422';
  end if;
  if exists (select 1 from interview_feedback f where f.interview_id = p_interview_id and not (f.interviewer_id = any (v_ids))) then
    raise exception 'An interviewer who already submitted feedback cannot be removed from this interview' using errcode = 'HR409';
  end if;

  perform interview_lock(v_ids || v_old_ids, v_app.candidate_id);

  if exists (select 1 from interviews where application_id = v_iv.application_id and status = 'scheduled'
             and interview_id <> p_interview_id and lower(btrim(round_name)) = lower(btrim(p_round_name))) then
    raise exception 'Another "%" is already scheduled for this application', btrim(p_round_name) using errcode = 'HR409';
  end if;
  if v_time or v_panel then
    v_conflicts := interview_assert_no_conflicts(v_ids, p_starts_at, p_ends_at, v_iv.application_id, p_interview_id, p_allow_conflicts);
  end if;

  v_before := interview_snapshot(p_interview_id);

  update interviews set
    round_name = btrim(p_round_name), interview_type = p_interview_type,
    starts_at = p_starts_at, ends_at = p_ends_at, timezone = p_timezone,
    meeting_link = v_link, location = v_location,
    instructions = coalesce(btrim(p_instructions), ''), hr_notes = coalesce(btrim(p_hr_notes), ''),
    updated_by = p_actor
  where interview_id = p_interview_id;

  if v_panel then
    delete from interview_assignments where interview_id = p_interview_id and not (interviewer_id = any (v_ids));
    insert into interview_assignments (interview_id, interviewer_id, assigned_by)
    select p_interview_id, x, p_actor from unnest(v_ids) as x
    on conflict (interview_id, interviewer_id) do nothing;
  end if;

  insert into interview_history (interview_id, action, previous_values, updated_values, reason, performed_by, performed_by_name)
  values (p_interview_id, v_action, v_before, interview_snapshot(p_interview_id),
          concat_ws(' · ', v_reason, case when jsonb_array_length(v_conflicts) > 0 then 'kept despite ' || jsonb_array_length(v_conflicts) || ' overlapping interview(s)' end),
          p_actor, coalesce(nullif(v_actor.full_name, ''), v_actor.email));

  if v_logistics then
    perform interview_emit('interview_rescheduled', p_interview_id, jsonb_build_object('previous', v_before - 'hr_notes'));
  end if;
  return jsonb_build_object('interview_id', p_interview_id, 'action', v_action, 'conflicts_overridden', jsonb_array_length(v_conflicts));
end $$;

-- 4c. Cancel ----------------------------------------------------------------------
create or replace function cancel_interview(p_actor uuid, p_interview_id uuid, p_reason text)
returns jsonb
language plpgsql set search_path = public as $$
declare
  v_actor  profiles%rowtype;
  v_iv     interviews%rowtype;
  v_reason text := btrim(coalesce(p_reason, ''));
  v_before jsonb;
  v_status application_status;
begin
  v_actor := interview_require_hr(p_actor);
  select * into v_iv from interviews where interview_id = p_interview_id for update;
  if not found then
    raise exception 'Interview not found' using errcode = 'HR404';
  end if;
  if v_iv.status <> 'scheduled' then
    raise exception 'Only scheduled interviews can be cancelled (this one is %)', v_iv.status using errcode = 'HR409';
  end if;
  if length(v_reason) not between 5 and 2000 then
    raise exception 'Give a cancellation reason (5–2,000 characters)' using errcode = 'HR422';
  end if;

  v_before := interview_snapshot(p_interview_id);
  update interviews set status = 'cancelled', cancellation_reason = v_reason, cancelled_at = now(),
                        cancelled_by = p_actor, updated_by = p_actor
  where interview_id = p_interview_id;

  insert into interview_history (interview_id, action, previous_values, updated_values, reason, performed_by, performed_by_name)
  values (p_interview_id, 'cancelled', v_before, interview_snapshot(p_interview_id), v_reason,
          p_actor, coalesce(nullif(v_actor.full_name, ''), v_actor.email));

  v_status := interview_sync_application(v_iv.application_id, p_actor, format('%s cancelled', v_iv.round_name));
  perform interview_emit('interview_cancelled', p_interview_id);
  return jsonb_build_object('interview_id', p_interview_id, 'status', 'cancelled', 'application_status', v_status);
end $$;

-- 4d. Complete --------------------------------------------------------------------
create or replace function complete_interview(p_actor uuid, p_interview_id uuid, p_note text default null)
returns jsonb
language plpgsql set search_path = public as $$
declare
  v_actor  profiles%rowtype;
  v_iv     interviews%rowtype;
  v_note   text := nullif(btrim(coalesce(p_note, '')), '');
  v_status application_status;
begin
  v_actor := interview_require_hr(p_actor);
  select * into v_iv from interviews where interview_id = p_interview_id for update;
  if not found then
    raise exception 'Interview not found' using errcode = 'HR404';
  end if;
  if v_iv.status <> 'scheduled' then
    raise exception 'Only scheduled interviews can be marked as completed (this one is %)', v_iv.status using errcode = 'HR409';
  end if;
  if v_iv.starts_at > now() then
    raise exception 'This interview has not started yet' using errcode = 'HR422';
  end if;
  if length(coalesce(v_note, '')) > 2000 then
    raise exception 'Keep the note under 2,000 characters' using errcode = 'HR422';
  end if;

  update interviews set status = 'completed', completed_at = now(), completed_by = p_actor, updated_by = p_actor
  where interview_id = p_interview_id;

  insert into interview_history (interview_id, action, previous_values, updated_values, reason, performed_by, performed_by_name)
  values (p_interview_id, 'completed', jsonb_build_object('status', 'scheduled'), jsonb_build_object('status', 'completed'), v_note,
          p_actor, coalesce(nullif(v_actor.full_name, ''), v_actor.email));

  v_status := interview_sync_application(v_iv.application_id, p_actor, format('%s completed', v_iv.round_name));
  perform interview_emit('interview_completed', p_interview_id);
  return jsonb_build_object('interview_id', p_interview_id, 'status', 'completed', 'application_status', v_status);
end $$;

-- 4e. Decision (HR only — never automatic) ----------------------------------------
create or replace function record_interview_decision(
  p_actor               uuid,
  p_interview_id        uuid,
  p_decision            interview_decision,
  p_reason              text default null,
  p_rejection_category  rejection_category default null
) returns jsonb
language plpgsql set search_path = public as $$
declare
  v_actor  profiles%rowtype;
  v_iv     interviews%rowtype;
  v_app    applications%rowtype;
  v_new    application_status;
  v_id     uuid;
  v_reason text := nullif(btrim(coalesce(p_reason, '')), '');
begin
  v_actor := interview_require_hr(p_actor);
  if p_decision is null then
    raise exception 'Choose a decision' using errcode = 'HR422';
  end if;
  select * into v_iv from interviews where interview_id = p_interview_id;
  if not found then
    raise exception 'Interview not found' using errcode = 'HR404';
  end if;
  select * into v_app from applications where application_id = v_iv.application_id for update;

  if v_iv.status <> 'completed' then
    raise exception 'Mark the interview as completed before recording a decision' using errcode = 'HR409';
  end if;
  if v_app.status::text in ('selected', 'rejected') then
    raise exception 'This application already has a final decision (%). Reopen it from the pipeline to change it.', v_app.status
      using errcode = 'HR409';
  end if;
  if v_app.status::text not in ('interview_scheduled', 'interview_completed') then
    raise exception 'The application is no longer in the interview stage' using errcode = 'HR409';
  end if;
  if length(coalesce(v_reason, '')) > 2000 then
    raise exception 'Keep the reason under 2,000 characters' using errcode = 'HR422';
  end if;
  if p_decision in ('selected', 'rejected')
     and exists (select 1 from interviews where application_id = v_app.application_id and status = 'scheduled') then
    raise exception 'Complete or cancel the remaining scheduled interviews before making a final decision' using errcode = 'HR409';
  end if;

  v_new := v_app.status;
  if p_decision = 'selected' then
    perform change_application_status(v_app.application_id, 'selected', p_actor,
      coalesce('Interview decision: ' || v_reason, 'Selected after interviews'));
    v_new := 'selected';
  elsif p_decision = 'rejected' then
    if p_rejection_category is null or v_reason is null or length(v_reason) < 10 then
      raise exception 'A rejection needs a category and an explanation of at least 10 characters' using errcode = 'HR422';
    end if;
    perform change_application_status(v_app.application_id, 'rejected', p_actor, 'Rejected after interviews',
      p_rejection_category, v_reason);
    v_new := 'rejected';
  end if;

  insert into interview_decisions (application_id, interview_id, decision, decision_reason, previous_status, new_status, decided_by, decided_by_name)
  values (v_app.application_id, p_interview_id, p_decision, coalesce(v_reason, ''), v_app.status, v_new,
          p_actor, coalesce(nullif(v_actor.full_name, ''), v_actor.email))
  returning decision_id into v_id;

  insert into interview_history (interview_id, action, previous_values, updated_values, reason, performed_by, performed_by_name)
  values (p_interview_id, 'decision_recorded', jsonb_build_object('application_status', v_app.status),
          jsonb_build_object('decision', p_decision, 'application_status', v_new), v_reason,
          p_actor, coalesce(nullif(v_actor.full_name, ''), v_actor.email));

  perform interview_emit('interview_decision_updated', p_interview_id, jsonb_build_object('decision', p_decision, 'application_status', v_new));
  return jsonb_build_object('decision_id', v_id, 'decision', p_decision, 'application_status', v_new);
end $$;

-- 4f. Feedback (signed-in interviewer, own assignments only) ----------------------
create or replace function submit_interview_feedback(
  p_interview_id       uuid,
  p_technical          smallint,
  p_communication      smallint,
  p_problem_solving    smallint,
  p_experience         smallint,
  p_overall            smallint,
  p_strengths          text,
  p_improvement_areas  text,
  p_comments           text,
  p_recommendation     public.interview_recommendation
) returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_interviewer uuid := public.current_interviewer_id();
  v_name        text;
  v_iv          public.interviews%rowtype;
  v_app_status  text;
  v_existing    uuid;
  v_id          uuid;
begin
  if v_interviewer is null then
    raise exception 'Sign in with an interviewer account to submit feedback' using errcode = 'HR403';
  end if;
  select * into v_iv from public.interviews where interview_id = p_interview_id;
  -- Same answer for "does not exist" and "not yours": no probing.
  if not found or not exists (select 1 from public.interview_assignments
                              where interview_id = p_interview_id and interviewer_id = v_interviewer) then
    raise exception 'Interview not found' using errcode = 'HR404';
  end if;
  if v_iv.status::text = 'cancelled' then
    raise exception 'This interview was cancelled' using errcode = 'HR409';
  end if;
  if v_iv.starts_at > now() then
    raise exception 'Feedback opens once the interview has started' using errcode = 'HR422';
  end if;
  select status::text into v_app_status from public.applications where application_id = v_iv.application_id;
  if v_app_status in ('selected', 'rejected') then
    raise exception 'A final decision has been recorded for this application, so feedback is locked' using errcode = 'HR409';
  end if;
  if p_recommendation is null
     or coalesce(p_technical, 0) not between 1 and 5 or coalesce(p_communication, 0) not between 1 and 5
     or coalesce(p_problem_solving, 0) not between 1 and 5 or coalesce(p_experience, 0) not between 1 and 5
     or coalesce(p_overall, 0) not between 1 and 5 then
    raise exception 'Rate every criterion from 1 to 5 and choose a recommendation' using errcode = 'HR422';
  end if;
  if length(coalesce(p_strengths, '')) > 4000 or length(coalesce(p_improvement_areas, '')) > 4000 or length(coalesce(p_comments, '')) > 4000 then
    raise exception 'Each text field must be 4,000 characters or fewer' using errcode = 'HR422';
  end if;

  select full_name into v_name from public.interviewers where interviewer_id = v_interviewer;
  select feedback_id into v_existing from public.interview_feedback where interview_id = p_interview_id and interviewer_id = v_interviewer;

  insert into public.interview_feedback as f (interview_id, interviewer_id, technical_knowledge_rating, communication_rating,
      problem_solving_rating, experience_rating, overall_rating, strengths, improvement_areas, comments, recommendation)
  values (p_interview_id, v_interviewer, p_technical, p_communication, p_problem_solving, p_experience, p_overall,
          btrim(coalesce(p_strengths, '')), btrim(coalesce(p_improvement_areas, '')), btrim(coalesce(p_comments, '')), p_recommendation)
  on conflict (interview_id, interviewer_id) do update set
    technical_knowledge_rating = excluded.technical_knowledge_rating,
    communication_rating       = excluded.communication_rating,
    problem_solving_rating     = excluded.problem_solving_rating,
    experience_rating          = excluded.experience_rating,
    overall_rating             = excluded.overall_rating,
    strengths                  = excluded.strengths,
    improvement_areas          = excluded.improvement_areas,
    comments                   = excluded.comments,
    recommendation             = excluded.recommendation
  returning f.feedback_id into v_id;

  insert into public.interview_history (interview_id, action, updated_values, performed_by, performed_by_name)
  values (p_interview_id, case when v_existing is null then 'feedback_submitted' else 'feedback_updated' end,
          jsonb_build_object('interviewer_id', v_interviewer, 'overall_rating', p_overall, 'recommendation', p_recommendation),
          auth.uid(), coalesce(v_name, 'Interviewer'));

  return jsonb_build_object('feedback_id', v_id, 'updated', v_existing is not null);
end $$;


-- -----------------------------------------------------------------------------
-- 5. READ MODELS
-- -----------------------------------------------------------------------------

-- Legacy views (same columns as before); interview columns now come from the
-- application's next scheduled interview, else its latest one.
create view applications_full_view
with (security_invoker = true) as
select
  a.application_id, a.candidate_id,
  'CAND-' || upper(left(md5(a.candidate_id::text), 8)) as candidate_code,
  a.job_id, j.title as job_title, d.name as department, j.min_passing_score,
  c.full_name, c.email, c.phone, a.resume_path, a.status,
  coalesce(sc.overall_match_score, a.ai_overall_score) as ai_overall_score, a.ai_score_breakdown, a.extracted_skills, a.missing_skills, a.ai_summary,
  a.meets_threshold, a.applied_at, a.parsed_at, a.updated_at,
  nx.starts_at as interview_start, nx.ends_at as interview_end, nx.interviewer_name,
  nx.interview_type as interview_mode, nx.meeting_link
from applications a
join candidates   c on c.candidate_id = a.candidate_id
join jobs         j on j.job_id = a.job_id
join departments  d on d.department_id = j.department_id
left join resume_screenings sc on sc.screening_id = a.screening_id
left join lateral (
  select iv.starts_at, iv.ends_at, iv.interview_type, iv.meeting_link,
         (select string_agg(i.full_name, ', ' order by i.full_name)
          from interview_assignments ia join interviewers i on i.interviewer_id = ia.interviewer_id
          where ia.interview_id = iv.interview_id) as interviewer_name
  from interviews iv
  where iv.application_id = a.application_id and iv.status <> 'cancelled'
  order by (iv.status = 'scheduled') desc, case when iv.status = 'scheduled' then iv.starts_at end asc, iv.starts_at desc
  limit 1
) nx on true;

create view candidates_anonymized_view
with (security_invoker = true) as
select
  a.application_id,
  'CAND-' || upper(left(md5(a.candidate_id::text), 8)) as candidate_code,
  a.job_id, j.title as job_title, d.name as department, j.min_passing_score, a.status,
  a.ai_overall_score, a.ai_score_breakdown, a.extracted_skills, a.missing_skills, a.ai_summary,
  a.meets_threshold, a.applied_at, a.parsed_at, a.updated_at,
  nx.starts_at as interview_start, nx.ends_at as interview_end, nx.interviewer_name,
  nx.interview_type as interview_mode, nx.meeting_link
from applications a
join jobs         j on j.job_id = a.job_id
join departments  d on d.department_id = j.department_id
left join lateral (
  select iv.starts_at, iv.ends_at, iv.interview_type, iv.meeting_link,
         (select string_agg(i.full_name, ', ' order by i.full_name)
          from interview_assignments ia join interviewers i on i.interviewer_id = ia.interviewer_id
          where ia.interview_id = iv.interview_id) as interviewer_name
  from interviews iv
  where iv.application_id = a.application_id and iv.status <> 'cancelled'
  order by (iv.status = 'scheduled') desc, case when iv.status = 'scheduled' then iv.starts_at end asc, iv.starts_at desc
  limit 1
) nx on true;

-- HR list / calendar read model.
drop view if exists interviews_overview;
create view interviews_overview
with (security_invoker = true) as
select
  iv.interview_id, iv.application_id, iv.round_number, iv.round_name, iv.interview_type,
  iv.starts_at, iv.ends_at, iv.timezone, iv.meeting_link, iv.location, iv.status,
  iv.cancelled_at, iv.completed_at, iv.created_at, iv.updated_at,
  a.candidate_id, c.full_name as candidate_name, c.email as candidate_email, c.profile_picture_path,
  a.job_id, j.title as job_title, d.name as department, a.status as application_status,
  coalesce(asg.interviewer_ids, '{}') as interviewer_ids,
  coalesce(asg.interviewer_names, '{}') as interviewer_names,
  coalesce(asg.assigned_count, 0) as assigned_count,
  coalesce(fb.feedback_count, 0) as feedback_count
from interviews iv
join applications a on a.application_id = iv.application_id
join candidates  c  on c.candidate_id = a.candidate_id
join jobs        j  on j.job_id = a.job_id
join departments d  on d.department_id = j.department_id
left join lateral (
  select array_agg(i.interviewer_id order by i.full_name) as interviewer_ids,
         array_agg(i.full_name order by i.full_name) as interviewer_names,
         count(*)::int as assigned_count
  from interview_assignments ia join interviewers i on i.interviewer_id = ia.interviewer_id
  where ia.interview_id = iv.interview_id
) asg on true
left join lateral (
  select count(*)::int as feedback_count from interview_feedback f where f.interview_id = iv.interview_id
) fb on true;

drop view if exists interviewers_overview;
create view interviewers_overview
with (security_invoker = true) as
select
  i.interviewer_id, i.full_name, i.email, i.designation, i.department_id, d.name as department,
  i.is_active, i.profile_id is not null as has_account, i.created_at,
  coalesce(s.total_assigned, 0) as total_assigned,
  coalesce(s.upcoming, 0) as upcoming,
  coalesce(s.completed, 0) as completed,
  coalesce(f.feedback_submitted, 0) as feedback_submitted
from interviewers i
left join departments d on d.department_id = i.department_id
left join lateral (
  select count(*)::int as total_assigned,
         count(*) filter (where iv.status = 'scheduled' and iv.ends_at >= now())::int as upcoming,
         count(*) filter (where iv.status = 'completed')::int as completed
  from interview_assignments ia join interviews iv on iv.interview_id = ia.interview_id
  where ia.interviewer_id = i.interviewer_id
) s on true
left join lateral (
  select count(*)::int as feedback_submitted from interview_feedback fb where fb.interviewer_id = i.interviewer_id
) f on true;

-- Interviewer workspace: only interviews assigned to the signed-in
-- interviewer, without HR notes, cancellation reasons or other feedback.
drop view if exists my_assigned_interviews;
create view my_assigned_interviews
with (security_barrier = true) as
select
  iv.interview_id, iv.application_id, iv.round_number, iv.round_name, iv.interview_type,
  iv.starts_at, iv.ends_at, iv.timezone, iv.meeting_link, iv.location, iv.instructions, iv.status,
  a.candidate_id, c.full_name as candidate_name, j.job_id, j.title as job_title, d.name as department,
  (a.status::text in ('selected', 'rejected')) as feedback_locked,
  coalesce((select array_agg(i.full_name order by i.full_name)
            from public.interview_assignments p join public.interviewers i on i.interviewer_id = p.interviewer_id
            where p.interview_id = iv.interview_id), '{}') as panel,
  f.feedback_id, f.submitted_at as feedback_submitted_at, f.updated_at as feedback_updated_at
from public.interviews iv
join public.interview_assignments ia on ia.interview_id = iv.interview_id and ia.interviewer_id = public.current_interviewer_id()
join public.applications a  on a.application_id = iv.application_id
join public.candidates c    on c.candidate_id = a.candidate_id
join public.jobs j          on j.job_id = a.job_id
join public.departments d   on d.department_id = j.department_id
left join public.interview_feedback f on f.interview_id = iv.interview_id and f.interviewer_id = ia.interviewer_id;

-- Candidate portal: the signed-in candidate's own interviews. No interviewer
-- identities, feedback, ratings, HR notes or cancellation reasons; the
-- meeting link only while the interview is scheduled.
drop view if exists my_interviews;
create view my_interviews
with (security_barrier = true) as
select
  iv.interview_id, iv.application_id, j.job_id, j.title as job_title, d.name as department,
  iv.round_number, iv.round_name, iv.interview_type, iv.starts_at, iv.ends_at, iv.timezone, iv.status,
  case when iv.status = 'scheduled' then iv.meeting_link end as meeting_link,
  case when iv.status <> 'cancelled' then iv.location end as location,
  case when iv.status <> 'cancelled' then iv.instructions else '' end as instructions,
  iv.cancelled_at, iv.updated_at
from public.interviews iv
join public.applications a  on a.application_id = iv.application_id
join public.jobs j          on j.job_id = a.job_id
join public.departments d   on d.department_id = j.department_id
where a.candidate_id = public.current_candidate_id();

-- Interview dashboard counters. "Today" is passed in by the app (the start
-- and end of today in the organisation's time zone).
create or replace function interview_dashboard_summary(p_day_start timestamptz, p_day_end timestamptz)
returns jsonb
language sql stable set search_path = public as $$
  select jsonb_build_object(
    'total',            (select count(*) from interviews),
    'upcoming',         (select count(*) from interviews where status = 'scheduled' and starts_at >= now()),
    'today',            (select count(*) from interviews where status <> 'cancelled' and starts_at >= p_day_start and starts_at < p_day_end),
    'completed',        (select count(*) from interviews where status = 'completed'),
    'cancelled',        (select count(*) from interviews where status = 'cancelled'),
    'awaiting_completion', (select count(*) from interviews where status = 'scheduled' and ends_at < now()),
    'pending_feedback', (select count(*) from interviews iv
                         where iv.status <> 'cancelled' and iv.starts_at <= now()
                           and exists (select 1 from interview_assignments ia
                                       where ia.interview_id = iv.interview_id
                                         and not exists (select 1 from interview_feedback f
                                                         where f.interview_id = iv.interview_id and f.interviewer_id = ia.interviewer_id)))
  );
$$;

-- Main dashboard: "scheduled interviews" now counts real upcoming interviews.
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
    'scheduled_interviews',   (select count(*) from interviews where status = 'scheduled' and ends_at >= now()),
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
-- 6. ROW LEVEL SECURITY & GRANTS
--    HR: is_hr(). Interviewers: my_assigned_interviews, their own feedback and
--    submit_interview_feedback(). Candidates: my_interviews only.
--    All other writes go through the functions above (service_role).
-- -----------------------------------------------------------------------------
alter table interviews            enable row level security;
alter table interview_assignments enable row level security;
alter table interview_feedback    enable row level security;
alter table interview_history     enable row level security;
alter table interview_decisions   enable row level security;
alter table interview_events      enable row level security;
alter table interviewers          enable row level security;

drop policy if exists "hr read interviews" on interviews;
create policy "hr read interviews" on interviews for select to authenticated using (is_hr());
drop policy if exists "hr read assignments" on interview_assignments;
create policy "hr read assignments" on interview_assignments for select to authenticated using (is_hr());
drop policy if exists "interviewer read own assignments" on interview_assignments;
create policy "interviewer read own assignments" on interview_assignments for select to authenticated
  using (interviewer_id = current_interviewer_id());
drop policy if exists "hr read feedback" on interview_feedback;
create policy "hr read feedback" on interview_feedback for select to authenticated using (is_hr());
drop policy if exists "interviewer read own feedback" on interview_feedback;
create policy "interviewer read own feedback" on interview_feedback for select to authenticated
  using (interviewer_id = current_interviewer_id());
drop policy if exists "hr read interview history" on interview_history;
create policy "hr read interview history" on interview_history for select to authenticated using (is_hr());
drop policy if exists "hr read decisions" on interview_decisions;
create policy "hr read decisions" on interview_decisions for select to authenticated using (is_hr());
-- interview_events: no policies — service_role only (Phase 7 consumer).

drop policy if exists "hr manage interviewers" on interviewers;
create policy "hr manage interviewers" on interviewers for all to authenticated using (is_hr()) with check (is_hr());
drop policy if exists "interviewer read self" on interviewers;
create policy "interviewer read self" on interviewers for select to authenticated using (profile_id = auth.uid());

revoke all on interviews, interview_assignments, interview_feedback, interview_history, interview_decisions, interview_events
  from anon, authenticated;
revoke all on interviewers from anon;
grant select on interviews, interview_assignments, interview_feedback, interview_history, interview_decisions to authenticated;
grant select, insert, update on interviewers to authenticated;   -- RLS: HR (write), self (read)
grant all on interviews, interview_assignments, interview_feedback, interview_history, interview_decisions, interview_events, interviewers
  to service_role;

revoke all on applications_full_view, candidates_anonymized_view, interviews_overview, interviewers_overview from anon, authenticated;
grant select on applications_full_view, candidates_anonymized_view, interviews_overview, interviewers_overview to service_role;
revoke all on my_assigned_interviews, my_interviews from anon;
grant select on my_assigned_interviews, my_interviews to authenticated;

revoke execute on function interview_require_hr(uuid) from public, anon, authenticated;
revoke execute on function interview_validate(text, interview_mode, timestamptz, timestamptz, text, text, text, text, text) from public, anon, authenticated;
revoke execute on function interview_check_interviewers(uuid[]) from public, anon, authenticated;
revoke execute on function interview_conflicts(uuid[], timestamptz, timestamptz, uuid, uuid) from public, anon, authenticated;
revoke execute on function interview_snapshot(uuid) from public, anon, authenticated;
revoke execute on function interview_emit(text, uuid, jsonb) from public, anon, authenticated;
revoke execute on function interview_when(timestamptz, text) from public, anon, authenticated;
revoke execute on function interview_lock(uuid[], uuid) from public, anon, authenticated;
revoke execute on function interview_assert_no_conflicts(uuid[], timestamptz, timestamptz, uuid, uuid, boolean) from public, anon, authenticated;
revoke execute on function interview_sync_application(uuid, uuid, text) from public, anon, authenticated;
revoke execute on function schedule_interview(uuid, uuid, text, interview_mode, timestamptz, timestamptz, text, text, text, text, text, uuid[], boolean) from public, anon, authenticated;
revoke execute on function update_interview(uuid, uuid, text, interview_mode, timestamptz, timestamptz, text, text, text, text, text, uuid[], text, boolean) from public, anon, authenticated;
revoke execute on function cancel_interview(uuid, uuid, text) from public, anon, authenticated;
revoke execute on function complete_interview(uuid, uuid, text) from public, anon, authenticated;
revoke execute on function record_interview_decision(uuid, uuid, interview_decision, text, rejection_category) from public, anon, authenticated;
revoke execute on function interview_dashboard_summary(timestamptz, timestamptz) from public, anon, authenticated;
grant execute on function
  interview_require_hr(uuid),
  interview_validate(text, interview_mode, timestamptz, timestamptz, text, text, text, text, text),
  interview_check_interviewers(uuid[]),
  interview_conflicts(uuid[], timestamptz, timestamptz, uuid, uuid),
  interview_snapshot(uuid),
  interview_emit(text, uuid, jsonb),
  interview_when(timestamptz, text),
  interview_lock(uuid[], uuid),
  interview_assert_no_conflicts(uuid[], timestamptz, timestamptz, uuid, uuid, boolean),
  interview_sync_application(uuid, uuid, text),
  schedule_interview(uuid, uuid, text, interview_mode, timestamptz, timestamptz, text, text, text, text, text, uuid[], boolean),
  update_interview(uuid, uuid, text, interview_mode, timestamptz, timestamptz, text, text, text, text, text, uuid[], text, boolean),
  cancel_interview(uuid, uuid, text),
  complete_interview(uuid, uuid, text),
  record_interview_decision(uuid, uuid, interview_decision, text, rejection_category),
  interview_dashboard_summary(timestamptz, timestamptz)
to service_role;

revoke execute on function current_interviewer_id() from public, anon;
revoke execute on function claim_interviewer_account() from public, anon;
revoke execute on function submit_interview_feedback(uuid, smallint, smallint, smallint, smallint, smallint, text, text, text, interview_recommendation) from public, anon;
grant execute on function current_interviewer_id(), claim_interviewer_account(),
  submit_interview_feedback(uuid, smallint, smallint, smallint, smallint, smallint, text, text, text, interview_recommendation)
  to authenticated, service_role;

commit;

-- -----------------------------------------------------------------------------
-- After running: add interviewers in HR → Interviews → Interviewers. To give
-- one a login, create the user in Supabase → Authentication → Users (tick
-- "Auto confirm") with the same e-mail; they sign in at /interviewer-sign-in
-- and the account is linked automatically on first visit.
-- -----------------------------------------------------------------------------
