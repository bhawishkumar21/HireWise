-- =============================================================================
-- HireWise — Phase 7: e-mail notifications (n8n)
--
-- Run after 0001–0006 (Supabase → SQL editor → paste → Run). Safe to re-run.
--
--   1. email_outbox  — one row per (business event × recipient). Rows are
--                      written by triggers IN THE SAME TRANSACTION as the
--                      business change, so an e-mail is queued if and only if
--                      the change committed. A failed e-mail never undoes it.
--   2. email_logs    — immutable delivery history (one row per attempt result).
--   3. Event triggers on application_status_history, resume_parsing_results,
--      resume_screenings and the Phase 6 interview_events outbox.
--   4. Delivery state machine (service_role only), used by the Next.js server:
--        email_claim_due → (POST to n8n) → email_claim_for_send → (n8n sends)
--        → email_record_result; email_dispatch_failed; email_retry.
--   5. RLS: no policies for anon/authenticated — only the server can read.
--
-- Status flow of an outbox row:
--   pending ─claim_due─▶ processing ─result: sent──────────▶ sent
--                            │       ─result: permanent────▶ failed
--                            │       ─result: temporary────▶ retry_scheduled ─▶ (claim_due again)
--                            │       ─dispatch failed──────▶ retry_scheduled / failed
--                            │       ─lease expired, never claimed by n8n ─▶ re-dispatched
--                            └───────lease expired after n8n claimed it ───▶ failed ("outcome unknown",
--                                    never re-sent automatically → no duplicate e-mails)
--   pending/retry_scheduled older than the max age ─▶ skipped (stale, never sent)
--   failed ─HR "Retry"─▶ pending
-- =============================================================================

begin;

-- -----------------------------------------------------------------------------
-- 1. TYPES & SMALL SCHEMA EXTENSIONS
-- -----------------------------------------------------------------------------
do $$ begin
  create type email_status as enum ('pending', 'processing', 'sent', 'failed', 'retry_scheduled', 'skipped');
exception when duplicate_object then null; end $$;

do $$ begin
  create type email_event_type as enum (
    'application_submitted', 'resume_processed', 'screening_completed', 'application_shortlisted',
    'application_rejected', 'interview_scheduled', 'interview_rescheduled', 'candidate_selected');
exception when duplicate_object then null; end $$;

do $$ begin
  create type email_recipient_role as enum ('candidate', 'hr', 'interviewer');
exception when duplicate_object then null; end $$;

do $$ begin
  create type email_delivery_status as enum ('sent', 'failed_temporary', 'failed_permanent', 'dispatch_failed', 'outcome_unknown', 'skipped');
exception when duplicate_object then null; end $$;

-- Interviewer notification setting (Phase 6 table).
alter table interviewers add column if not exists email_notifications boolean not null default true;

-- Expose the setting to the HR interviewer list (same definition as 0006,
-- one column appended — CREATE OR REPLACE VIEW allows that).
create or replace view interviewers_overview
with (security_invoker = true) as
select
  i.interviewer_id, i.full_name, i.email, i.designation, i.department_id, d.name as department,
  i.is_active, i.profile_id is not null as has_account, i.created_at,
  coalesce(s.total_assigned, 0) as total_assigned,
  coalesce(s.upcoming, 0) as upcoming,
  coalesce(s.completed, 0) as completed,
  coalesce(f.feedback_submitted, 0) as feedback_submitted,
  i.email_notifications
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
revoke all on interviewers_overview from anon, authenticated;
grant select on interviewers_overview to service_role;

-- Who ran a screening: the HR recipient of the "screening completed" e-mail.
alter table resume_screenings add column if not exists requested_by uuid references profiles (id) on delete set null;


-- -----------------------------------------------------------------------------
-- 2. OUTBOX & LOGS
-- -----------------------------------------------------------------------------
create table if not exists email_outbox (
  id                      uuid primary key default gen_random_uuid(),
  -- Public id of the event: sent to n8n and written to every log row.
  event_id                uuid not null unique default gen_random_uuid(),
  -- Business identity of the notification. Saving the same event twice hits
  -- this constraint and is ignored (ON CONFLICT DO NOTHING).
  dedupe_key              text not null unique check (length(dedupe_key) <= 300),
  event_type              email_event_type not null,
  recipient_email         text not null check (recipient_email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' and length(recipient_email) <= 254),
  recipient_name          text not null default '' check (length(recipient_name) <= 160),
  recipient_role          email_recipient_role not null,
  related_candidate_id    uuid references candidates (candidate_id) on delete set null,
  related_application_id  uuid references applications (application_id) on delete set null,
  related_interview_id    uuid references interviews (interview_id) on delete set null,
  related_screening_id    uuid references resume_screenings (screening_id) on delete set null,
  related_parsing_id      uuid references resume_parsing_results (parsing_id) on delete set null,
  -- Snapshot of the values the e-mail shows, taken when the event happened.
  -- Never contains HR notes, feedback, rejection reasons or resume contents.
  payload                 jsonb not null default '{}'::jsonb check (jsonb_typeof(payload) = 'object'),
  status                  email_status not null default 'pending',
  retry_count             integer not null default 0 check (retry_count >= 0),   -- delivery attempts started
  max_attempts            integer not null default 5 check (max_attempts between 1 and 20),
  next_attempt_at         timestamptz not null default now(),
  -- Current attempt: n8n must echo the token; a stale or replayed token is refused.
  attempt_token           uuid,
  lease_expires_at        timestamptz,
  dispatched_at           timestamptz,
  claimed_at              timestamptz,
  subject                 text,
  template_name           text,
  provider                text,
  provider_message_id     text,
  last_error              text check (last_error is null or length(last_error) <= 2000),
  sent_at                 timestamptz,
  -- Set when HR retries a failed row (restarts the stale-row clock).
  requeued_at             timestamptz,
  created_at              timestamptz not null default now(),
  updated_at              timestamptz not null default now(),
  constraint chk_outbox_sent check (status <> 'sent' or sent_at is not null),
  constraint chk_outbox_processing check (status <> 'processing' or (attempt_token is not null and lease_expires_at is not null))
);
create index if not exists idx_outbox_due        on email_outbox (next_attempt_at) where status in ('pending', 'retry_scheduled');
create index if not exists idx_outbox_processing on email_outbox (lease_expires_at) where status = 'processing';
create index if not exists idx_outbox_status     on email_outbox (status, created_at desc);
create index if not exists idx_outbox_created    on email_outbox (created_at desc);
create index if not exists idx_outbox_application on email_outbox (related_application_id);
create index if not exists idx_outbox_interview  on email_outbox (related_interview_id);

drop trigger if exists set_updated_at on email_outbox;
create trigger set_updated_at before update on email_outbox
  for each row execute function trg_set_updated_at();

create table if not exists email_logs (
  id                   bigint generated always as identity primary key,
  outbox_id            uuid not null references email_outbox (id) on delete cascade,
  event_id             uuid not null,
  attempt              integer not null check (attempt >= 0),
  recipient_email      text not null,
  subject              text,
  template_name        text not null,
  delivery_status      email_delivery_status not null,
  provider             text,
  provider_message_id  text,
  error_message        text check (error_message is null or length(error_message) <= 2000),
  sent_at              timestamptz,
  created_at           timestamptz not null default now()
);
create index if not exists idx_email_logs_outbox  on email_logs (outbox_id, created_at);
create index if not exists idx_email_logs_event   on email_logs (event_id);
create index if not exists idx_email_logs_created on email_logs (created_at desc);

-- Delivery history is append-only.
drop trigger if exists email_logs_immutable on email_logs;
create trigger email_logs_immutable before update or delete on email_logs
  for each row execute function trg_record_immutable();


-- -----------------------------------------------------------------------------
-- 3. ENQUEUE HELPERS
-- -----------------------------------------------------------------------------
create or replace function email_enqueue(
  p_type         email_event_type,
  p_dedupe_key   text,
  p_email        text,
  p_name         text,
  p_role         email_recipient_role,
  p_payload      jsonb,
  p_candidate    uuid default null,
  p_application  uuid default null,
  p_interview    uuid default null,
  p_screening    uuid default null,
  p_parsing      uuid default null
) returns void
language plpgsql security definer set search_path = public as $$
declare
  v_email text := lower(btrim(coalesce(p_email, '')));
begin
  if v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then
    return;  -- no usable address: nothing to send
  end if;
  insert into email_outbox (event_type, dedupe_key, recipient_email, recipient_name, recipient_role, payload,
                            related_candidate_id, related_application_id, related_interview_id, related_screening_id, related_parsing_id)
  values (p_type, p_dedupe_key, v_email, left(coalesce(btrim(p_name), ''), 160), p_role, coalesce(p_payload, '{}'::jsonb),
          p_candidate, p_application, p_interview, p_screening, p_parsing)
  on conflict (dedupe_key) do nothing;
end $$;

-- Candidate + job context for an application (candidate-safe fields only).
create or replace function email_application_context(p_application_id uuid)
returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'application_id', a.application_id,
    'candidate_id', c.candidate_id,
    'candidate_name', c.full_name,
    'candidate_email', c.email,
    'job_id', j.job_id,
    'job_title', j.title,
    'department', coalesce(d.name, ''),
    'applied_at', a.applied_at)
  from applications a
  join candidates c on c.candidate_id = a.candidate_id
  join jobs j on j.job_id = a.job_id
  left join departments d on d.department_id = j.department_id
  where a.application_id = p_application_id;
$$;


-- -----------------------------------------------------------------------------
-- 4. EVENT TRIGGERS
--    Each body is wrapped in an exception block: a notification problem logs a
--    warning and never rolls back the application / screening / interview change.
-- -----------------------------------------------------------------------------

-- 4a. Application status history → submitted / shortlisted / rejected / selected
create or replace function trg_email_on_status_change()
returns trigger
language plpgsql security definer set search_path = public as $$
declare
  v_ctx   jsonb;
  v_by_hr boolean;
  v_type  email_event_type;
begin
  begin
    -- Only HR-authored stage changes notify (system syncs and legacy paths don't).
    v_by_hr := new.changed_by_id is not null
               and exists (select 1 from profiles where id = new.changed_by_id and role in ('hr', 'admin'));

    v_type := case
      when new.old_status is null and new.new_status = 'applied' then 'application_submitted'
      -- Forward moves only: a cancelled interview syncing back to "shortlisted" is not news.
      when new.new_status = 'shortlisted' and new.old_status in ('applied', 'screening', 'under_review') and v_by_hr then 'application_shortlisted'
      when new.new_status = 'rejected' and v_by_hr then 'application_rejected'
      when new.new_status = 'selected' and v_by_hr then 'candidate_selected'
    end;
    if v_type is null then
      return null;
    end if;

    v_ctx := email_application_context(new.application_id);
    if v_ctx is null then
      return null;
    end if;
    -- One e-mail per application and event type, ever: re-saving, reopening
    -- and re-deciding never sends the same notification twice.
    perform email_enqueue(
      v_type, v_type::text || ':' || new.application_id::text,
      v_ctx ->> 'candidate_email', v_ctx ->> 'candidate_name', 'candidate',
      (v_ctx - 'candidate_email') || jsonb_build_object('status_changed_at', new.changed_at),
      p_candidate => (v_ctx ->> 'candidate_id')::uuid, p_application => new.application_id);
  exception when others then
    raise warning 'HireWise e-mail enqueue failed for status history %: %', new.history_id, sqlerrm;
  end;
  return null;
end $$;

drop trigger if exists email_on_status_change on application_status_history;
create trigger email_on_status_change after insert on application_status_history
  for each row execute function trg_email_on_status_change();


-- 4b. Resume processing → one e-mail per resume and outcome (success / failure)
create or replace function trg_email_on_parsing()
returns trigger
language plpgsql security definer set search_path = public as $$
declare
  v_c   candidates%rowtype;
  v_job text;
  v_outcome text;
begin
  begin
    if new.status not in ('review_required', 'completed', 'failed')
       or (tg_op = 'UPDATE' and old.status is not distinct from new.status) then
      return null;
    end if;
    -- review_required → completed is an HR approval step, not a new outcome.
    if tg_op = 'UPDATE' and old.status = 'review_required' and new.status = 'completed' then
      return null;
    end if;
    -- Only failures the candidate can fix (unreadable / invalid file) are e-mailed.
    -- AI outages, rate limits or a missing API key are ours: HR re-runs them.
    if new.status = 'failed' and coalesce(new.error_code, '') <> 'invalid_file' then
      return null;
    end if;
    select * into v_c from candidates where candidate_id = new.candidate_id;
    if not found then
      return null;
    end if;
    select j.title into v_job
    from applications a join jobs j on j.job_id = a.job_id
    where a.candidate_id = new.candidate_id and new.resume_id is not null and a.resume_id = new.resume_id
    order by a.applied_at desc limit 1;

    v_outcome := case when new.status = 'failed' then 'failed' else 'success' end;
    perform email_enqueue(
      'resume_processed',
      'resume_processed:' || coalesce(new.resume_id, new.parsing_id)::text || ':' || v_outcome,
      v_c.email, v_c.full_name, 'candidate',
      jsonb_build_object(
        'candidate_id', v_c.candidate_id, 'candidate_name', v_c.full_name,
        'processing_status', new.status, 'resume_file_name', new.resume_file_name,
        'job_title', v_job, 'processed_at', coalesce(new.completed_at, now())),
      p_candidate => v_c.candidate_id, p_parsing => new.parsing_id);
  exception when others then
    raise warning 'HireWise e-mail enqueue failed for parsing %: %', new.parsing_id, sqlerrm;
  end;
  return null;
end $$;

drop trigger if exists email_on_parsing on resume_parsing_results;
create trigger email_on_parsing after insert or update of status on resume_parsing_results
  for each row execute function trg_email_on_parsing();


-- 4c. AI screening completed → HR notification (never the candidate)
create or replace function trg_email_on_screening()
returns trigger
language plpgsql security definer set search_path = public as $$
declare
  v_c      candidates%rowtype;
  v_job    text;
  v_app    uuid;
  v_to     profiles%rowtype;
begin
  begin
    if new.status <> 'completed' or (tg_op = 'UPDATE' and old.status = 'completed') then
      return null;
    end if;
    select * into v_c from candidates where candidate_id = new.candidate_id;
    select title into v_job from jobs where job_id = new.job_id;
    select application_id into v_app from applications where candidate_id = new.candidate_id and job_id = new.job_id;

    -- Recipient: the HR user who ran it → the application's owner → the job's creator.
    select p.* into v_to from profiles p
    where p.role in ('hr', 'admin')
      and p.id = coalesce(
            new.requested_by,
            (select assigned_to from applications where application_id = v_app),
            (select created_by from jobs where job_id = new.job_id))
    limit 1;
    if not found then
      return null;
    end if;

    perform email_enqueue(
      'screening_completed', 'screening_completed:' || new.screening_id::text || ':' || v_to.id::text,
      v_to.email, coalesce(nullif(v_to.full_name, ''), v_to.email), 'hr',
      jsonb_build_object(
        'screening_id', new.screening_id, 'application_id', v_app,
        'candidate_id', new.candidate_id, 'candidate_name', coalesce(v_c.full_name, 'Candidate'),
        'job_title', coalesce(v_job, (new.job_configuration_snapshot ->> 'title'), 'Job'),
        'overall_match_score', new.overall_match_score, 'recommendation', new.recommendation,
        'completed_at', coalesce(new.completed_at, now()),
        'recipient_name', coalesce(nullif(v_to.full_name, ''), v_to.email)),
      p_candidate => new.candidate_id, p_application => v_app, p_screening => new.screening_id);
  exception when others then
    raise warning 'HireWise e-mail enqueue failed for screening %: %', new.screening_id, sqlerrm;
  end;
  return null;
end $$;

drop trigger if exists email_on_screening on resume_screenings;
create trigger email_on_screening after insert or update of status on resume_screenings
  for each row execute function trg_email_on_screening();


-- 4d. Phase 6 interview_events → interview scheduled / rescheduled
--     (candidate + every active assigned interviewer with notifications on)
create or replace function trg_email_on_interview_event()
returns trigger
language plpgsql security definer set search_path = public as $$
declare
  v_type   email_event_type;
  v_base   jsonb;
  v_names  jsonb;
  r        record;
begin
  begin
    if new.event_type not in ('interview_scheduled', 'interview_rescheduled') then
      update interview_events set processed_at = now() where event_id = new.event_id;
      return null;
    end if;
    v_type := new.event_type::email_event_type;

    select coalesce(jsonb_agg(i.full_name order by i.full_name), '[]'::jsonb) into v_names
    from interview_assignments ia join interviewers i on i.interviewer_id = ia.interviewer_id
    where ia.interview_id = new.interview_id;

    -- The Phase 6 payload already excludes hr_notes; keep an explicit allow-list anyway.
    v_base := jsonb_build_object(
      'interview_id', new.interview_id, 'application_id', new.application_id,
      'candidate_name', new.payload #>> '{candidate,full_name}',
      'job_title', new.payload #>> '{job,title}',
      'round_number', new.payload -> 'round_number', 'round_name', new.payload ->> 'round_name',
      'interview_type', new.payload ->> 'interview_type',
      'starts_at', new.payload ->> 'starts_at', 'ends_at', new.payload ->> 'ends_at', 'timezone', new.payload ->> 'timezone',
      'meeting_link', new.payload ->> 'meeting_link', 'location', new.payload ->> 'location',
      'instructions', coalesce(new.payload ->> 'instructions', ''),
      'interviewers', v_names);
    if v_type = 'interview_rescheduled' and new.payload ? 'previous' then
      v_base := v_base || jsonb_build_object('previous', jsonb_build_object(
        'starts_at', new.payload #>> '{previous,starts_at}', 'ends_at', new.payload #>> '{previous,ends_at}',
        'timezone', new.payload #>> '{previous,timezone}', 'interview_type', new.payload #>> '{previous,interview_type}',
        'meeting_link', new.payload #>> '{previous,meeting_link}', 'location', new.payload #>> '{previous,location}'));
    end if;

    -- Scheduled: once per interview and recipient. Rescheduled: once per change.
    perform email_enqueue(
      v_type,
      v_type::text || ':' || case when v_type = 'interview_scheduled' then new.interview_id::text else new.event_id::text end || ':candidate',
      new.payload #>> '{candidate,email}', new.payload #>> '{candidate,full_name}', 'candidate',
      v_base || jsonb_build_object('recipient_role', 'candidate'),
      p_candidate => (new.payload #>> '{candidate,candidate_id}')::uuid,
      p_application => new.application_id, p_interview => new.interview_id);

    for r in
      select i.interviewer_id, i.full_name, i.email
      from interview_assignments ia join interviewers i on i.interviewer_id = ia.interviewer_id
      where ia.interview_id = new.interview_id and i.is_active and i.email_notifications
    loop
      perform email_enqueue(
        v_type,
        v_type::text || ':' || case when v_type = 'interview_scheduled' then new.interview_id::text else new.event_id::text end
          || ':interviewer:' || r.interviewer_id::text,
        r.email, r.full_name, 'interviewer',
        v_base || jsonb_build_object('recipient_role', 'interviewer', 'recipient_name', r.full_name),
        p_application => new.application_id, p_interview => new.interview_id);
    end loop;

    update interview_events set processed_at = now(), processing_error = null where event_id = new.event_id;
  exception when others then
    raise warning 'HireWise e-mail enqueue failed for interview event %: %', new.event_id, sqlerrm;
  end;
  return null;
end $$;

drop trigger if exists email_on_interview_event on interview_events;
create trigger email_on_interview_event after insert on interview_events
  for each row execute function trg_email_on_interview_event();


-- -----------------------------------------------------------------------------
-- 5. DELIVERY STATE MACHINE (service_role only)
-- -----------------------------------------------------------------------------
-- Backoff after a temporary failure: attempt 1 → 1 min, 2 → 5, 3 → 15, 4+ → 60.
create or replace function email_backoff(p_attempt integer)
returns interval language sql immutable as $$
  select case when p_attempt <= 1 then interval '1 minute'
              when p_attempt = 2 then interval '5 minutes'
              when p_attempt = 3 then interval '15 minutes'
              else interval '60 minutes' end;
$$;

create or replace function email_log(p_row email_outbox, p_status email_delivery_status, p_error text, p_message_id text default null)
returns void language sql set search_path = public as $$
  insert into email_logs (outbox_id, event_id, attempt, recipient_email, subject, template_name, delivery_status,
                          provider, provider_message_id, error_message, sent_at)
  values (p_row.id, p_row.event_id, p_row.retry_count, p_row.recipient_email, p_row.subject,
          coalesce(p_row.template_name, p_row.event_type::text), p_status, p_row.provider, p_message_id,
          left(p_error, 2000), case when p_status = 'sent' then now() end);
$$;

-- Picks due rows and hands each a fresh attempt token + lease. Also resolves
-- expired leases and expires stale rows. Concurrent callers never get the same row.
create or replace function email_claim_due(p_limit integer default 20, p_lease_seconds integer default 300, p_max_age_hours integer default 72)
returns table (event_id uuid, event_type email_event_type, attempt_token uuid, attempt integer)
language plpgsql set search_path = public as $$
#variable_conflict use_column
declare
  r email_outbox%rowtype;
begin
  -- n8n claimed the e-mail but never reported back: it may or may not have
  -- been sent. Never re-send automatically (no duplicates); HR can retry.
  for r in
    select * from email_outbox o
    where o.status = 'processing' and o.lease_expires_at < now() and o.claimed_at is not null
    for update skip locked
  loop
    update email_outbox o set status = 'failed', attempt_token = null, lease_expires_at = null,
      last_error = 'Outcome unknown: n8n accepted the e-mail but never reported a result. Check the n8n execution log before retrying.'
    where o.id = r.id returning * into r;
    perform email_log(r, 'outcome_unknown', r.last_error);
  end loop;

  -- Stale: don't deliver old news (e.g. a backlog when production delivery is switched on).
  for r in
    select * from email_outbox o
    where o.status in ('pending', 'retry_scheduled') and coalesce(o.requeued_at, o.created_at) < now() - make_interval(hours => greatest(p_max_age_hours, 1))
    for update skip locked
  loop
    update email_outbox o set status = 'skipped', last_error = 'Not sent: older than ' || p_max_age_hours || ' hours when it became due.'
    where o.id = r.id returning * into r;
    perform email_log(r, 'skipped', r.last_error);
  end loop;

  return query
  with due as (
    select o.id from email_outbox o
    where (o.status in ('pending', 'retry_scheduled') and o.next_attempt_at <= now())
       -- Dispatched but never claimed (n8n down / webhook lost): safe to re-dispatch.
       or (o.status = 'processing' and o.lease_expires_at < now() and o.claimed_at is null)
    order by o.next_attempt_at
    limit greatest(least(p_limit, 100), 1)
    for update skip locked
  )
  update email_outbox o set
    status = 'processing',
    retry_count = o.retry_count + 1,
    attempt_token = gen_random_uuid(),
    lease_expires_at = now() + make_interval(secs => greatest(p_lease_seconds, 30)),
    dispatched_at = now(),
    claimed_at = null
  from due where o.id = due.id
  returning o.event_id, o.event_type, o.attempt_token, o.retry_count;
end $$;

-- Retry or fail a row after a temporary problem (dispatch or delivery).
create or replace function email_schedule_retry(p_id uuid, p_error text)
returns email_status language plpgsql set search_path = public as $$
declare
  v email_outbox%rowtype;
begin
  update email_outbox o set
    status = case when o.retry_count >= o.max_attempts then 'failed'::email_status else 'retry_scheduled'::email_status end,
    next_attempt_at = now() + email_backoff(o.retry_count),
    attempt_token = null, lease_expires_at = null, claimed_at = null,
    last_error = left(p_error, 2000)
  where o.id = p_id returning * into v;
  return v.status;
end $$;

-- The POST to n8n failed (network error / non-2xx).
create or replace function email_dispatch_failed(p_event_id uuid, p_token uuid, p_error text)
returns email_status language plpgsql set search_path = public as $$
declare
  r email_outbox%rowtype;
begin
  select * into r from email_outbox where event_id = p_event_id for update;
  if not found or r.status <> 'processing' or r.attempt_token is distinct from p_token or r.claimed_at is not null then
    return r.status;  -- n8n got it after all, or the attempt is no longer current
  end if;
  perform email_log(r, 'dispatch_failed', p_error);
  return email_schedule_retry(r.id, 'n8n webhook: ' || p_error);
end $$;

-- n8n asks for the e-mail it was told about. Succeeds once per attempt token.
create or replace function email_claim_for_send(
  p_event_id uuid, p_token uuid, p_subject text, p_template text, p_provider text, p_send_window_seconds integer default 600
) returns email_outbox
language plpgsql set search_path = public as $$
declare
  r email_outbox%rowtype;
begin
  select * into r from email_outbox where event_id = p_event_id for update;
  if not found then
    raise exception 'Unknown e-mail event' using errcode = 'HR404';
  end if;
  if r.status = 'sent' then
    raise exception 'This e-mail was already sent' using errcode = 'HR409', hint = 'already_sent';
  end if;
  if r.status <> 'processing' or r.attempt_token is distinct from p_token then
    raise exception 'This delivery attempt is no longer current' using errcode = 'HR409', hint = 'stale_attempt';
  end if;
  if r.claimed_at is not null then
    raise exception 'This delivery attempt was already claimed' using errcode = 'HR409', hint = 'already_claimed';
  end if;
  if r.lease_expires_at < now() then
    raise exception 'This delivery attempt expired' using errcode = 'HR409', hint = 'expired';
  end if;
  update email_outbox set claimed_at = now(), subject = left(p_subject, 300), template_name = p_template, provider = p_provider,
    lease_expires_at = now() + make_interval(secs => greatest(p_send_window_seconds, 60))
  where id = r.id returning * into r;
  return r;
end $$;

-- n8n reports what the provider said. Idempotent per attempt token.
create or replace function email_record_result(
  p_event_id uuid, p_token uuid, p_outcome text, p_provider_message_id text default null, p_error text default null
) returns jsonb
language plpgsql set search_path = public as $$
declare
  r email_outbox%rowtype;
  v_status email_status;
begin
  if p_outcome not in ('sent', 'temporary', 'permanent') then
    raise exception 'outcome must be sent, temporary or permanent' using errcode = 'HR422';
  end if;
  select * into r from email_outbox where event_id = p_event_id for update;
  if not found then
    raise exception 'Unknown e-mail event' using errcode = 'HR404';
  end if;
  if r.status <> 'processing' or r.attempt_token is distinct from p_token or r.claimed_at is null then
    -- Duplicate report (n8n retried the callback) or a stale attempt: no change.
    return jsonb_build_object('status', r.status, 'duplicate', true);
  end if;

  if p_outcome = 'sent' then
    update email_outbox set status = 'sent', sent_at = now(), provider_message_id = left(p_provider_message_id, 300),
      attempt_token = null, lease_expires_at = null, last_error = null
    where id = r.id returning * into r;
    perform email_log(r, 'sent', null, r.provider_message_id);
    v_status := 'sent';
  elsif p_outcome = 'permanent' then
    update email_outbox set status = 'failed', attempt_token = null, lease_expires_at = null,
      last_error = left(coalesce(p_error, 'Permanent delivery failure'), 2000)
    where id = r.id returning * into r;
    perform email_log(r, 'failed_permanent', r.last_error);
    v_status := 'failed';
  else
    perform email_log(r, 'failed_temporary', coalesce(p_error, 'Temporary delivery failure'));
    v_status := email_schedule_retry(r.id, coalesce(p_error, 'Temporary delivery failure'));
  end if;
  return jsonb_build_object('status', v_status, 'duplicate', false);
end $$;

-- HR: send a failed / skipped notification again (three more attempts).
create or replace function email_retry(p_event_id uuid, p_actor uuid)
returns email_status language plpgsql set search_path = public as $$
declare
  r email_outbox%rowtype;
begin
  if not exists (select 1 from profiles where id = p_actor and role in ('hr', 'admin')) then
    raise exception 'Only HR users can retry notifications' using errcode = 'HR403';
  end if;
  select * into r from email_outbox where event_id = p_event_id for update;
  if not found then
    raise exception 'Notification not found' using errcode = 'HR404';
  end if;
  if r.status not in ('failed', 'skipped') then
    raise exception 'Only failed or skipped notifications can be retried' using errcode = 'HR409';
  end if;
  update email_outbox set status = 'pending', next_attempt_at = now(), max_attempts = least(retry_count + 3, 20),
    attempt_token = null, lease_expires_at = null, claimed_at = null,
    requeued_at = now()   -- restarts the stale-row clock
  where id = r.id;
  return 'pending';
end $$;

create or replace function email_outbox_summary()
returns jsonb language sql stable set search_path = public as $$
  select jsonb_build_object(
    'pending',         count(*) filter (where status = 'pending'),
    'processing',      count(*) filter (where status = 'processing'),
    'retry_scheduled', count(*) filter (where status = 'retry_scheduled'),
    'sent',            count(*) filter (where status = 'sent'),
    'failed',          count(*) filter (where status = 'failed'),
    'skipped',         count(*) filter (where status = 'skipped'))
  from email_outbox;
$$;


-- -----------------------------------------------------------------------------
-- 6. SECURITY
-- -----------------------------------------------------------------------------
-- RLS on, no policies for anon/authenticated: candidates, interviewers and the
-- browser can never read the outbox or the logs. The Next.js server uses the
-- service role after verifying HR access (lib/hr-auth.ts).
alter table email_outbox enable row level security;
alter table email_logs   enable row level security;
revoke all on email_outbox, email_logs from public, anon, authenticated;
grant select, insert, update on email_outbox to service_role;
grant select, insert on email_logs to service_role;

do $$
declare f text;
begin
  foreach f in array array[
    'email_enqueue(email_event_type, text, text, text, email_recipient_role, jsonb, uuid, uuid, uuid, uuid, uuid)',
    'email_application_context(uuid)',
    'email_log(email_outbox, email_delivery_status, text, text)',
    'email_claim_due(integer, integer, integer)',
    'email_schedule_retry(uuid, text)',
    'email_dispatch_failed(uuid, uuid, text)',
    'email_claim_for_send(uuid, uuid, text, text, text, integer)',
    'email_record_result(uuid, uuid, text, text, text)',
    'email_retry(uuid, uuid)',
    'email_outbox_summary()'
  ] loop
    execute format('revoke execute on function %s from public, anon, authenticated', f);
    execute format('grant execute on function %s to service_role', f);
  end loop;
end $$;

-- Trigger functions run as their owner (SECURITY DEFINER) so a candidate
-- submitting an application can queue its confirmation without table access.
revoke execute on function trg_email_on_status_change() from public, anon, authenticated;
revoke execute on function trg_email_on_parsing() from public, anon, authenticated;
revoke execute on function trg_email_on_screening() from public, anon, authenticated;
revoke execute on function trg_email_on_interview_event() from public, anon, authenticated;

commit;
