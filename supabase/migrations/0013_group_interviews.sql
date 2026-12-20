-- =============================================================================
--  HireWise — Migration 0013: group (combined) interviews
--
--  Run ONCE in the Supabase SQL Editor, after 0012. Safe to re-run.
--  Additive: no table, column or row is dropped or rewritten. Existing
--  (individual) interviews are untouched and keep working exactly as before.
--
--  Model
--    interview_sessions   one row per group interview: the job and the shared
--                         meeting details (round, time, time zone, format,
--                         meeting link / location, instructions, HR notes).
--    interviews           unchanged: still one row PER CANDIDATE APPLICATION.
--                         A group participant is an interviews row whose new
--                         session_id points at the session. Each participant
--                         keeps its own status, history, feedback, decision,
--                         e-mails and pipeline stage — applications are never
--                         merged. Individual interviews have session_id NULL.
--    interview_assignments / interview_feedback
--                         unchanged: per participant row, so feedback is
--                         always (session, candidate, application, interviewer)
--                         and never one record for the whole group.
--
--  The participant rows carry the session's meeting details too (every
--  existing read model, e-mail, conflict check and the candidate portal read
--  them there). That copy is written ONLY by the session functions below; a
--  guard trigger refuses any other change, so it cannot drift.
--
--  New write paths (HR, service_role): schedule_group_interview,
--  update_group_interview, cancel_group_interview, complete_group_interview.
--  Per participant, the existing cancel_interview (remove one candidate),
--  complete_interview, record_interview_decision and
--  submit_interview_feedback keep working unchanged.
--
--  E-mail: every candidate still gets their own invitation (same shared
--  link, no other candidates' names). Interviewers get ONE e-mail per group
--  session instead of one per candidate.
--
--  Custom SQLSTATEs: HR401/403/404/409/422 as in earlier migrations.
-- =============================================================================

begin;

-- -----------------------------------------------------------------------------
-- 1. SESSIONS
-- -----------------------------------------------------------------------------
create table if not exists interview_sessions (
  session_id      uuid primary key default gen_random_uuid(),
  job_id          uuid not null references jobs (job_id) on delete restrict,
  round_name      text not null check (length(btrim(round_name)) between 2 and 80),
  interview_type  interview_mode not null default 'online',
  starts_at       timestamptz not null,
  ends_at         timestamptz not null,
  timezone        text not null default 'UTC' check (length(timezone) between 1 and 64),
  meeting_link    text check (meeting_link is null or length(meeting_link) <= 500),
  location        text check (location is null or length(location) <= 300),
  instructions    text not null default '' check (length(instructions) <= 4000),
  hr_notes        text not null default '' check (length(hr_notes) <= 4000),
  created_by      uuid references profiles (id) on delete set null,
  updated_by      uuid references profiles (id) on delete set null,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  constraint chk_session_time_order check (ends_at > starts_at),
  constraint chk_session_duration   check (ends_at - starts_at <= interval '12 hours')
);
create index if not exists idx_sessions_job    on interview_sessions (job_id, starts_at);
create index if not exists idx_sessions_starts on interview_sessions (starts_at);

drop trigger if exists set_updated_at on interview_sessions;
create trigger set_updated_at before update on interview_sessions
  for each row execute function trg_set_updated_at();
drop trigger if exists session_no_delete on interview_sessions;
create trigger session_no_delete before delete on interview_sessions
  for each row execute function trg_interview_no_delete();

alter table interviews add column if not exists session_id uuid references interview_sessions (session_id) on delete restrict;
create index if not exists idx_interviews_session on interviews (session_id) where session_id is not null;


-- -----------------------------------------------------------------------------
-- 2. GUARDS — a participant's shared details and panel change only through
--    the session functions (they set hirewise.session_write for their own
--    transaction). Status changes (cancel / complete) are not affected.
-- -----------------------------------------------------------------------------
create or replace function trg_interview_session_guard()
returns trigger language plpgsql set search_path = public as $$
begin
  if tg_op = 'INSERT' then
    if new.session_id is not null and coalesce(current_setting('hirewise.session_write', true), '') <> 'on' then
      raise exception 'Group interview participants are added through the group scheduler' using errcode = 'HR409';
    end if;
    return new;
  end if;
  if new.session_id is distinct from old.session_id then
    raise exception 'An interview cannot be moved into or out of a group interview' using errcode = 'HR409';
  end if;
  if new.session_id is not null and coalesce(current_setting('hirewise.session_write', true), '') <> 'on'
     and (new.round_name, new.interview_type, new.starts_at, new.ends_at, new.timezone,
          new.meeting_link, new.location, new.instructions, new.hr_notes)
         is distinct from
         (old.round_name, old.interview_type, old.starts_at, old.ends_at, old.timezone,
          old.meeting_link, old.location, old.instructions, old.hr_notes) then
    raise exception 'This interview is part of a group interview. Edit or reschedule the group session instead.'
      using errcode = 'HR409', hint = 'group_session';
  end if;
  return new;
end $$;

drop trigger if exists interview_session_guard on interviews;
create trigger interview_session_guard before insert or update on interviews
  for each row execute function trg_interview_session_guard();

create or replace function trg_assignment_session_guard()
returns trigger language plpgsql set search_path = public as $$
declare
  v_iv uuid := case when tg_op = 'DELETE' then old.interview_id else new.interview_id end;
begin
  if coalesce(current_setting('hirewise.session_write', true), '') <> 'on'
     and exists (select 1 from interviews where interview_id = v_iv and session_id is not null) then
    raise exception 'This interview is part of a group interview. Change the panel on the group session instead.'
      using errcode = 'HR409', hint = 'group_session';
  end if;
  return case when tg_op = 'DELETE' then old else new end;
end $$;

drop trigger if exists assignment_session_guard on interview_assignments;
create trigger assignment_session_guard before insert or delete on interview_assignments
  for each row execute function trg_assignment_session_guard();


-- -----------------------------------------------------------------------------
-- 3. CONFLICTS for a group: the interviewers' and every candidate's other
--    scheduled interviews, ignoring the session's own participants.
-- -----------------------------------------------------------------------------
create or replace function interview_session_conflicts(
  p_interviewer_ids uuid[], p_starts_at timestamptz, p_ends_at timestamptz,
  p_application_ids uuid[] default null, p_exclude_session uuid default null
) returns table (
  kind text, interviewer_id uuid, interviewer_name text, interview_id uuid,
  candidate_name text, job_title text, round_name text, starts_at timestamptz, ends_at timestamptz, timezone text
)
language sql stable set search_path = public as $$
  select c.*
  from interview_conflicts(p_interviewer_ids, p_starts_at, p_ends_at, null, null) c
  join interviews x on x.interview_id = c.interview_id
  where p_exclude_session is null or x.session_id is distinct from p_exclude_session
  union all
  select 'candidate', null, null, iv.interview_id, c.full_name, j.title, iv.round_name, iv.starts_at, iv.ends_at, iv.timezone
  from interviews iv
  join applications a on a.application_id = iv.application_id
  join candidates c   on c.candidate_id = a.candidate_id
  join jobs j         on j.job_id = a.job_id
  where iv.status = 'scheduled'
    and a.candidate_id in (select y.candidate_id from applications y where y.application_id = any (coalesce(p_application_ids, '{}'::uuid[])))
    and iv.starts_at < p_ends_at and iv.ends_at > p_starts_at
    and (p_exclude_session is null or iv.session_id is distinct from p_exclude_session)
  order by 8, 1;
$$;


-- -----------------------------------------------------------------------------
-- 4. SESSION FUNCTIONS (HR; the Next.js server calls them as service_role)
-- -----------------------------------------------------------------------------

-- 4a. Schedule -------------------------------------------------------------------
create or replace function schedule_group_interview(
  p_actor            uuid,
  p_job_id           uuid,
  p_application_ids  uuid[],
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
  v_name      text;
  v_apps      uuid[];
  v_ids       uuid[];
  v_app       applications%rowtype;
  v_session   uuid;
  v_app_id    uuid;
  v_iv        uuid;
  v_round     smallint;
  v_created   uuid[] := '{}';
  v_conflicts jsonb;
  v_note      text;
  v_link      text := case when p_interview_type::text = 'online' then nullif(btrim(p_meeting_link), '') end;
  v_location  text := case when p_interview_type::text = 'onsite' then nullif(btrim(p_location), '') end;
  r           record;
begin
  v_actor := interview_require_hr(p_actor);
  v_name  := coalesce(nullif(v_actor.full_name, ''), v_actor.email);

  if p_job_id is null or not exists (select 1 from jobs where job_id = p_job_id) then
    raise exception 'Choose the job for this group interview' using errcode = 'HR422';
  end if;
  select coalesce(array_agg(distinct x order by x), '{}') into v_apps
  from unnest(coalesce(p_application_ids, '{}'::uuid[])) as x where x is not null;
  if cardinality(v_apps) < 2 then
    raise exception 'Choose at least two candidates for a group interview (use a regular interview for one candidate)' using errcode = 'HR422';
  end if;
  if cardinality(v_apps) > 20 then
    raise exception 'A group interview can include at most 20 candidates' using errcode = 'HR422';
  end if;

  -- Lock every application (sorted, so concurrent bookings cannot deadlock) and check it.
  for r in select a.application_id from applications a where a.application_id = any (v_apps) order by a.application_id for update loop
    null;
  end loop;
  if (select count(*) from applications where application_id = any (v_apps)) <> cardinality(v_apps) then
    raise exception 'One of the selected applications no longer exists' using errcode = 'HR404';
  end if;
  for r in
    select a.application_id, a.job_id, a.status, c.full_name
    from applications a join candidates c on c.candidate_id = a.candidate_id
    where a.application_id = any (v_apps) order by c.full_name
  loop
    if r.job_id <> p_job_id then
      raise exception '% applied for a different job and cannot join this group interview', r.full_name using errcode = 'HR422';
    end if;
    if r.status::text not in ('shortlisted', 'interview_scheduled', 'interview_completed') then
      raise exception '%''s application is %, so it cannot be scheduled. Only shortlisted applications, or ones already in the interview stage, can be scheduled.',
        r.full_name, replace(r.status::text, '_', ' ') using errcode = 'HR422';
    end if;
    if exists (select 1 from interviews where application_id = r.application_id and status = 'scheduled'
               and lower(btrim(round_name)) = lower(btrim(p_round_name))) then
      raise exception 'A "%" is already scheduled for %. Reschedule that one instead of booking it twice.', btrim(p_round_name), r.full_name
        using errcode = 'HR409';
    end if;
  end loop;

  perform interview_validate(p_round_name, p_interview_type, p_starts_at, p_ends_at, p_timezone, v_link, v_location, p_instructions, p_hr_notes);
  if p_starts_at <= now() then
    raise exception 'The interview must start in the future' using errcode = 'HR422';
  end if;
  v_ids := interview_check_interviewers(p_interviewer_ids);

  for r in select distinct a.candidate_id from applications a where a.application_id = any (v_apps) order by 1 loop
    perform interview_lock(v_ids, r.candidate_id);
  end loop;

  select coalesce(jsonb_agg(to_jsonb(c)), '[]'::jsonb) into v_conflicts
  from interview_session_conflicts(v_ids, p_starts_at, p_ends_at, v_apps, null) c;
  if jsonb_array_length(v_conflicts) > 0 and not coalesce(p_allow_conflicts, false) then
    raise exception 'This time overlaps with other scheduled interviews'
      using errcode = 'HR409', detail = v_conflicts::text, hint = 'interview_conflict';
  end if;

  perform set_config('hirewise.session_write', 'on', true);

  insert into interview_sessions (job_id, round_name, interview_type, starts_at, ends_at, timezone, meeting_link, location,
                                  instructions, hr_notes, created_by, updated_by)
  values (p_job_id, btrim(p_round_name), p_interview_type, p_starts_at, p_ends_at, p_timezone, v_link, v_location,
          coalesce(btrim(p_instructions), ''), coalesce(btrim(p_hr_notes), ''), p_actor, p_actor)
  returning session_id into v_session;

  v_note := format('Group interview with %s candidates', cardinality(v_apps))
            || case when jsonb_array_length(v_conflicts) > 0 then ' · scheduled despite ' || jsonb_array_length(v_conflicts) || ' overlapping interview(s)' else '' end;

  foreach v_app_id in array v_apps loop
    select * into v_app from applications where application_id = v_app_id;
    select coalesce(max(round_number), 0) + 1 into v_round
    from interviews where application_id = v_app.application_id and status <> 'cancelled';

    insert into interviews (application_id, session_id, round_number, round_name, interview_type, starts_at, ends_at, timezone,
                            meeting_link, location, instructions, hr_notes, created_by, updated_by)
    values (v_app.application_id, v_session, v_round, btrim(p_round_name), p_interview_type, p_starts_at, p_ends_at, p_timezone,
            v_link, v_location, coalesce(btrim(p_instructions), ''), coalesce(btrim(p_hr_notes), ''), p_actor, p_actor)
    returning interview_id into v_iv;
    v_created := v_created || v_iv;

    insert into interview_assignments (interview_id, interviewer_id, assigned_by)
    select v_iv, x, p_actor from unnest(v_ids) as x;

    insert into interview_history (interview_id, action, updated_values, reason, performed_by, performed_by_name)
    values (v_iv, 'scheduled', interview_snapshot(v_iv) || jsonb_build_object('session_id', v_session), v_note, p_actor, v_name);

    -- Each application moves through the pipeline on its own.
    if v_app.status <> 'interview_scheduled' then
      perform change_application_status(v_app.application_id, 'interview_scheduled', p_actor,
        format('%s (group interview) scheduled for %s', btrim(p_round_name), interview_when(p_starts_at, p_timezone)));
    end if;
  end loop;

  -- Outbox events only once every participant exists, so the single
  -- interviewer e-mail can list the whole group.
  foreach v_iv in array v_created loop
    perform interview_emit('interview_scheduled', v_iv, jsonb_build_object('session_id', v_session));
  end loop;

  perform set_config('hirewise.session_write', 'off', true);
  return jsonb_build_object('session_id', v_session, 'interview_ids', to_jsonb(v_created),
                            'participants', cardinality(v_created), 'conflicts_overridden', jsonb_array_length(v_conflicts));
end $$;

-- 4b. Edit / reschedule ----------------------------------------------------------
-- Applies to every participant that is still scheduled (cancelled and
-- completed participants keep the details they had). Same rules as
-- update_interview: changing time, format, link, location or panel is a
-- reschedule and needs a reason; e-mails go out only for a reschedule.
create or replace function update_group_interview(
  p_actor            uuid,
  p_session_id       uuid,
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
  v_name       text;
  v_s          interview_sessions%rowtype;
  v_members    uuid[];
  v_apps       uuid[];
  v_ids        uuid[];
  v_old_ids    uuid[];
  v_before     jsonb;
  v_conflicts  jsonb := '[]'::jsonb;
  v_time       boolean;
  v_logistics  boolean;
  v_panel      boolean;
  v_action     text;
  v_change     text := gen_random_uuid()::text;
  v_reason     text := nullif(btrim(coalesce(p_reason, '')), '');
  v_link       text := case when p_interview_type::text = 'online' then nullif(btrim(p_meeting_link), '') end;
  v_location   text := case when p_interview_type::text = 'onsite' then nullif(btrim(p_location), '') end;
  v_iv         uuid;
  r            record;
begin
  v_actor := interview_require_hr(p_actor);
  v_name  := coalesce(nullif(v_actor.full_name, ''), v_actor.email);

  select * into v_s from interview_sessions where session_id = p_session_id for update;
  if not found then
    raise exception 'Group interview not found' using errcode = 'HR404';
  end if;
  select coalesce(array_agg(interview_id order by interview_id), '{}'), coalesce(array_agg(application_id order by interview_id), '{}')
    into v_members, v_apps
  from (select interview_id, application_id from interviews where session_id = p_session_id and status = 'scheduled' for update) m;
  if cardinality(v_members) = 0 then
    raise exception 'This group interview has no scheduled candidates left, so it cannot be edited' using errcode = 'HR409';
  end if;

  perform interview_validate(p_round_name, p_interview_type, p_starts_at, p_ends_at, p_timezone, v_link, v_location, p_instructions, p_hr_notes);
  v_ids := interview_check_interviewers(p_interviewer_ids);
  select coalesce(array_agg(distinct ia.interviewer_id order by ia.interviewer_id), '{}') into v_old_ids
  from interview_assignments ia where ia.interview_id = any (v_members);

  v_time      := p_starts_at <> v_s.starts_at or p_ends_at <> v_s.ends_at or p_timezone <> v_s.timezone;
  v_panel     := v_ids <> v_old_ids;
  v_logistics := v_time or v_panel or p_interview_type <> v_s.interview_type
                 or v_link is distinct from v_s.meeting_link or v_location is distinct from v_s.location;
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
  if exists (select 1 from interview_feedback f where f.interview_id = any (v_members) and not (f.interviewer_id = any (v_ids))) then
    raise exception 'An interviewer who already submitted feedback for a candidate in this group cannot be removed' using errcode = 'HR409';
  end if;

  for r in select distinct a.candidate_id from applications a where a.application_id = any (v_apps) order by 1 loop
    perform interview_lock(v_ids || v_old_ids, r.candidate_id);
  end loop;

  for r in
    select c.full_name from interviews iv
    join applications a on a.application_id = iv.application_id join candidates c on c.candidate_id = a.candidate_id
    where iv.application_id = any (v_apps) and iv.status = 'scheduled' and iv.session_id is distinct from p_session_id
      and lower(btrim(iv.round_name)) = lower(btrim(p_round_name))
    limit 1
  loop
    raise exception 'Another "%" is already scheduled for %', btrim(p_round_name), r.full_name using errcode = 'HR409';
  end loop;

  if v_time or v_panel then
    select coalesce(jsonb_agg(to_jsonb(c)), '[]'::jsonb) into v_conflicts
    from interview_session_conflicts(v_ids, p_starts_at, p_ends_at, v_apps, p_session_id) c;
    if jsonb_array_length(v_conflicts) > 0 and not coalesce(p_allow_conflicts, false) then
      raise exception 'This time overlaps with other scheduled interviews'
        using errcode = 'HR409', detail = v_conflicts::text, hint = 'interview_conflict';
    end if;
  end if;

  perform set_config('hirewise.session_write', 'on', true);

  update interview_sessions set
    round_name = btrim(p_round_name), interview_type = p_interview_type,
    starts_at = p_starts_at, ends_at = p_ends_at, timezone = p_timezone,
    meeting_link = v_link, location = v_location,
    instructions = coalesce(btrim(p_instructions), ''), hr_notes = coalesce(btrim(p_hr_notes), ''),
    updated_by = p_actor
  where session_id = p_session_id;

  foreach v_iv in array v_members loop
    v_before := interview_snapshot(v_iv);
    update interviews set
      round_name = btrim(p_round_name), interview_type = p_interview_type,
      starts_at = p_starts_at, ends_at = p_ends_at, timezone = p_timezone,
      meeting_link = v_link, location = v_location,
      instructions = coalesce(btrim(p_instructions), ''), hr_notes = coalesce(btrim(p_hr_notes), ''),
      updated_by = p_actor
    where interview_id = v_iv;

    if v_panel then
      delete from interview_assignments where interview_id = v_iv and not (interviewer_id = any (v_ids));
      insert into interview_assignments (interview_id, interviewer_id, assigned_by)
      select v_iv, x, p_actor from unnest(v_ids) as x
      on conflict (interview_id, interviewer_id) do nothing;
    end if;

    insert into interview_history (interview_id, action, previous_values, updated_values, reason, performed_by, performed_by_name)
    values (v_iv, v_action, v_before, interview_snapshot(v_iv),
            concat_ws(' · ', v_reason, 'group interview',
                      case when jsonb_array_length(v_conflicts) > 0 then 'kept despite ' || jsonb_array_length(v_conflicts) || ' overlapping interview(s)' end),
            p_actor, v_name);

    if v_logistics then
      perform interview_emit('interview_rescheduled', v_iv,
        jsonb_build_object('previous', v_before - 'hr_notes', 'session_id', p_session_id, 'session_change', v_change));
    end if;
  end loop;

  perform set_config('hirewise.session_write', 'off', true);
  return jsonb_build_object('session_id', p_session_id, 'action', v_action, 'participants', cardinality(v_members),
                            'conflicts_overridden', jsonb_array_length(v_conflicts));
end $$;

-- 4c. Cancel the whole session (each participant through cancel_interview, so
--     every application is synced back exactly as for an individual interview).
create or replace function cancel_group_interview(p_actor uuid, p_session_id uuid, p_reason text)
returns jsonb
language plpgsql set search_path = public as $$
declare
  v_reason text := btrim(coalesce(p_reason, ''));
  v_n      integer := 0;
  r        record;
begin
  perform interview_require_hr(p_actor);
  perform 1 from interview_sessions where session_id = p_session_id for update;
  if not found then
    raise exception 'Group interview not found' using errcode = 'HR404';
  end if;
  if length(v_reason) not between 5 and 2000 then
    raise exception 'Give a cancellation reason (5–2,000 characters)' using errcode = 'HR422';
  end if;
  for r in select interview_id from interviews where session_id = p_session_id and status = 'scheduled' order by interview_id loop
    perform cancel_interview(p_actor, r.interview_id, v_reason);
    v_n := v_n + 1;
  end loop;
  if v_n = 0 then
    raise exception 'This group interview has no scheduled candidates left to cancel' using errcode = 'HR409';
  end if;
  return jsonb_build_object('session_id', p_session_id, 'cancelled', v_n);
end $$;

-- 4d. Mark the whole session completed (each participant through complete_interview).
create or replace function complete_group_interview(p_actor uuid, p_session_id uuid, p_note text default null)
returns jsonb
language plpgsql set search_path = public as $$
declare
  v_s interview_sessions%rowtype;
  v_n integer := 0;
  r   record;
begin
  perform interview_require_hr(p_actor);
  select * into v_s from interview_sessions where session_id = p_session_id for update;
  if not found then
    raise exception 'Group interview not found' using errcode = 'HR404';
  end if;
  if v_s.starts_at > now() then
    raise exception 'This interview has not started yet' using errcode = 'HR422';
  end if;
  for r in select interview_id from interviews where session_id = p_session_id and status = 'scheduled' order by interview_id loop
    perform complete_interview(p_actor, r.interview_id, p_note);
    v_n := v_n + 1;
  end loop;
  if v_n = 0 then
    raise exception 'This group interview has no scheduled candidates left to complete' using errcode = 'HR409';
  end if;
  return jsonb_build_object('session_id', p_session_id, 'completed', v_n);
end $$;


-- -----------------------------------------------------------------------------
-- 5. E-MAIL — same as 0011 §5 for individual interviews. For a group
--    participant: the candidate copy is still per candidate (flagged
--    is_group, no other candidates' names); the interviewer copy is sent once
--    per session (dedupe key per session / per reschedule) and lists the group.
-- -----------------------------------------------------------------------------
create or replace function trg_email_on_interview_event()
returns trigger
language plpgsql security definer set search_path = public as $$
declare
  v_type     email_event_type;
  v_base     jsonb;
  v_names    jsonb;
  v_prev     jsonb;
  v_session  uuid;
  v_group    jsonb;
  v_key      text;
  r          record;
begin
  begin
    if new.event_type not in ('interview_scheduled', 'interview_rescheduled') then
      update interview_events set processed_at = now() where event_id = new.event_id;
      return null;
    end if;
    v_type := new.event_type::email_event_type;
    select session_id into v_session from interviews where interview_id = new.interview_id;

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
    -- Panel before the change (rescheduled events only).
    v_prev := case when v_type = 'interview_rescheduled' and jsonb_typeof(new.payload #> '{previous,interviewers}') = 'array'
                   then new.payload #> '{previous,interviewers}' end;

    -- Candidate: scheduled once per interview, rescheduled once per change.
    perform email_enqueue(
      v_type,
      v_type::text || ':' || case when v_type = 'interview_scheduled' then new.interview_id::text else new.event_id::text end || ':candidate',
      new.payload #>> '{candidate,email}', new.payload #>> '{candidate,full_name}', 'candidate',
      v_base || jsonb_build_object('recipient_role', 'candidate')
             || case when v_session is not null then jsonb_build_object('is_group', true) else '{}'::jsonb end,
      p_candidate => (new.payload #>> '{candidate,candidate_id}')::uuid,
      p_application => new.application_id, p_interview => new.interview_id);

    if v_session is not null then
      -- Everyone still scheduled in the session (names only, for the panel).
      select coalesce(jsonb_agg(c.full_name order by c.full_name), '[]'::jsonb) into v_group
      from interviews iv join applications a on a.application_id = iv.application_id
      join candidates c on c.candidate_id = a.candidate_id
      where iv.session_id = v_session and iv.status = 'scheduled';
    end if;

    for r in
      select i.interviewer_id, i.full_name, i.email
      from interview_assignments ia join interviewers i on i.interviewer_id = ia.interviewer_id
      where ia.interview_id = new.interview_id and i.is_active and i.email_notifications
    loop
      v_key := case
        when v_session is null then
          v_type::text || ':' || case when v_type = 'interview_scheduled' then new.interview_id::text else new.event_id::text end
        when v_type = 'interview_scheduled' then 'interview_scheduled:session:' || v_session::text
        else 'interview_rescheduled:session:' || v_session::text || ':' || coalesce(new.payload ->> 'session_change', new.event_id::text)
      end || ':interviewer:' || r.interviewer_id::text;

      perform email_enqueue(
        v_type, v_key,
        r.email, r.full_name, 'interviewer',
        v_base || jsonb_build_object(
          'recipient_role', 'interviewer', 'recipient_name', r.full_name,
          'newly_assigned', v_prev is not null and not exists (
            select 1 from jsonb_array_elements(v_prev) e where e ->> 'interviewer_id' = r.interviewer_id::text))
          || case when v_session is not null
                  then jsonb_build_object('session_id', v_session, 'group_candidates', v_group)
                  else '{}'::jsonb end,
        p_application => case when v_session is null then new.application_id end,
        p_interview => new.interview_id);
    end loop;

    update interview_events set processed_at = now(), processing_error = null where event_id = new.event_id;
  exception when others then
    raise warning 'HireWise e-mail enqueue failed for interview event %: %', new.event_id, sqlerrm;
  end;
  return null;
end $$;
revoke execute on function trg_email_on_interview_event() from public, anon, authenticated;


-- -----------------------------------------------------------------------------
-- 6. READ MODELS — existing views gain session_id as their LAST column
--    (create or replace keeps every existing column and its order).
-- -----------------------------------------------------------------------------
create or replace view interviews_overview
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
  coalesce(fb.feedback_count, 0) as feedback_count,
  iv.session_id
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

-- Interviewer workspace (0011 definition + session_id). Still filtered to the
-- signed-in, ACTIVE interviewer's own assignments by current_interviewer_id().
create or replace view my_assigned_interviews
with (security_barrier = true) as
select
  iv.interview_id, iv.application_id, iv.round_number, iv.round_name, iv.interview_type,
  iv.starts_at, iv.ends_at, iv.timezone, iv.meeting_link, iv.location, iv.instructions, iv.status,
  a.candidate_id, c.full_name as candidate_name, j.job_id, j.title as job_title, d.name as department,
  (a.status::text in ('selected', 'rejected')) as feedback_locked,
  coalesce((select array_agg(i.full_name order by i.full_name)
            from public.interview_assignments p join public.interviewers i on i.interviewer_id = p.interviewer_id
            where p.interview_id = iv.interview_id), '{}') as panel,
  f.feedback_id, f.submitted_at as feedback_submitted_at, f.updated_at as feedback_updated_at,
  f.recommendation as feedback_recommendation,
  iv.session_id
from public.interviews iv
join public.interview_assignments ia on ia.interview_id = iv.interview_id and ia.interviewer_id = public.current_interviewer_id()
join public.applications a  on a.application_id = iv.application_id
join public.candidates c    on c.candidate_id = a.candidate_id
join public.jobs j          on j.job_id = a.job_id
join public.departments d   on d.department_id = j.department_id
left join public.interview_feedback f on f.interview_id = iv.interview_id and f.interviewer_id = ia.interviewer_id;

-- Candidate portal (0006 definition + is_group). Never exposes the session
-- id, the other candidates or their number.
create or replace view my_interviews
with (security_barrier = true) as
select
  iv.interview_id, iv.application_id, j.job_id, j.title as job_title, d.name as department,
  iv.round_number, iv.round_name, iv.interview_type, iv.starts_at, iv.ends_at, iv.timezone, iv.status,
  case when iv.status = 'scheduled' then iv.meeting_link end as meeting_link,
  case when iv.status <> 'cancelled' then iv.location end as location,
  case when iv.status <> 'cancelled' then iv.instructions else '' end as instructions,
  iv.cancelled_at, iv.updated_at,
  (iv.session_id is not null) as is_group
from public.interviews iv
join public.applications a  on a.application_id = iv.application_id
join public.jobs j          on j.job_id = a.job_id
join public.departments d   on d.department_id = j.department_id
where a.candidate_id = public.current_candidate_id();

-- HR: one row per group session with its derived status and counts.
create or replace view interview_sessions_overview
with (security_invoker = true) as
select
  s.session_id, s.job_id, j.title as job_title, d.name as department,
  s.round_name, s.interview_type, s.starts_at, s.ends_at, s.timezone, s.meeting_link, s.location,
  s.created_at, s.updated_at,
  (case when count(*) filter (where iv.status = 'scheduled') > 0 then 'scheduled'
        when count(*) filter (where iv.status = 'completed') > 0 then 'completed'
        else 'cancelled' end)::interview_status as status,
  count(iv.interview_id)::int as participant_count,
  (count(*) filter (where iv.status = 'scheduled'))::int as scheduled_count,
  (count(*) filter (where iv.status = 'completed'))::int as completed_count,
  (count(*) filter (where iv.status = 'cancelled'))::int as cancelled_count
from interview_sessions s
join jobs j         on j.job_id = s.job_id
join departments d  on d.department_id = j.department_id
left join interviews iv on iv.session_id = s.session_id
group by s.session_id, j.title, d.name;


-- -----------------------------------------------------------------------------
-- 7. ROW LEVEL SECURITY & GRANTS
--    interview_sessions: HR read (RLS); writes only through the functions
--    above (service_role). Interviewers and candidates never read it
--    directly — they see their own participant rows through
--    my_assigned_interviews / my_interviews, as before.
-- -----------------------------------------------------------------------------
alter table interview_sessions enable row level security;
drop policy if exists "hr read interview sessions" on interview_sessions;
create policy "hr read interview sessions" on interview_sessions for select to authenticated using (is_hr());
revoke all on interview_sessions from anon, authenticated;
grant select on interview_sessions to authenticated;
grant all on interview_sessions to service_role;

revoke all on interviews_overview, interview_sessions_overview from anon, authenticated;
grant select on interviews_overview, interview_sessions_overview to service_role;
revoke all on my_assigned_interviews, my_interviews from anon;
grant select on my_assigned_interviews, my_interviews to authenticated;

revoke execute on function trg_interview_session_guard() from public, anon, authenticated;
revoke execute on function trg_assignment_session_guard() from public, anon, authenticated;
revoke execute on function interview_session_conflicts(uuid[], timestamptz, timestamptz, uuid[], uuid) from public, anon, authenticated;
revoke execute on function schedule_group_interview(uuid, uuid, uuid[], text, interview_mode, timestamptz, timestamptz, text, text, text, text, text, uuid[], boolean) from public, anon, authenticated;
revoke execute on function update_group_interview(uuid, uuid, text, interview_mode, timestamptz, timestamptz, text, text, text, text, text, uuid[], text, boolean) from public, anon, authenticated;
revoke execute on function cancel_group_interview(uuid, uuid, text) from public, anon, authenticated;
revoke execute on function complete_group_interview(uuid, uuid, text) from public, anon, authenticated;
grant execute on function
  interview_session_conflicts(uuid[], timestamptz, timestamptz, uuid[], uuid),
  schedule_group_interview(uuid, uuid, uuid[], text, interview_mode, timestamptz, timestamptz, text, text, text, text, text, uuid[], boolean),
  update_group_interview(uuid, uuid, text, interview_mode, timestamptz, timestamptz, text, text, text, text, text, uuid[], text, boolean),
  cancel_group_interview(uuid, uuid, text),
  complete_group_interview(uuid, uuid, text)
to service_role;

commit;

notify pgrst, 'reload schema';
