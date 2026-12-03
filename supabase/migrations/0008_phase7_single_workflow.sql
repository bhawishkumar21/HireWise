-- =============================================================================
-- HireWise — Phase 7b: single n8n workflow (Gmail + Google Sheets)
--
-- Run after 0007 (Supabase → SQL editor → paste → Run). Safe to re-run.
--
-- 0007 handed each e-mail to n8n and waited for a separate callback. The single
-- centralized workflow instead answers the dispatch request itself with what
-- Gmail and Google Sheets did, so:
--   * email_claim_due() now marks the attempt as handed to n8n (claimed_at);
--     an attempt whose result never came back is never re-sent automatically.
--   * email_record_delivery() stores the e-mail outcome AND the Google Sheets
--     outcome (recorded separately: a Sheets failure never fails the e-mail).
--   * email_record_sheets() stores the result of an HR "Resync records".
--   * Interviewer copies of interview e-mails don't write Sheets records
--     (the candidate's copy does), so each business event syncs once.
--   * email_claim_for_send / email_record_result (callback flow) are dropped.
-- =============================================================================

begin;

-- -----------------------------------------------------------------------------
-- 1. COLUMNS
-- -----------------------------------------------------------------------------
alter table email_outbox
  add column if not exists sync_records      boolean not null default true,
  add column if not exists sheets_status     text not null default 'pending',
  add column if not exists sheets_error      text,
  add column if not exists sheets_synced_at  timestamptz;

do $$ begin
  alter table email_outbox add constraint chk_outbox_sheets_status
    check (sheets_status in ('pending', 'synced', 'failed', 'skipped'));
exception when duplicate_object then null; end $$;
do $$ begin
  alter table email_outbox add constraint chk_outbox_sheets_error check (sheets_error is null or length(sheets_error) <= 2000);
exception when duplicate_object then null; end $$;

alter table email_logs
  add column if not exists sheets_status text,
  add column if not exists sheets_error  text check (sheets_error is null or length(sheets_error) <= 2000);

create index if not exists idx_outbox_sheets_failed on email_outbox (created_at desc) where sheets_status = 'failed';

-- One Sheets sync per business event: interviewer copies only send e-mail.
create or replace function trg_outbox_sync_records()
returns trigger language plpgsql set search_path = public as $$
begin
  new.sync_records := new.recipient_role <> 'interviewer';
  if not new.sync_records then
    new.sheets_status := 'skipped';
  end if;
  return new;
end $$;

drop trigger if exists outbox_sync_records on email_outbox;
create trigger outbox_sync_records before insert on email_outbox
  for each row execute function trg_outbox_sync_records();

update email_outbox set sync_records = false, sheets_status = 'skipped'
where recipient_role = 'interviewer' and sheets_status = 'pending';


-- -----------------------------------------------------------------------------
-- 2. STATE MACHINE (replaces the callback flow)
-- -----------------------------------------------------------------------------
drop function if exists email_claim_for_send(uuid, uuid, text, text, text, integer);
drop function if exists email_record_result(uuid, uuid, text, text, text);

-- Same as 0007, but the attempt counts as handed to n8n immediately
-- (claimed_at = now()): the dispatcher POSTs right after this returns.
create or replace function email_claim_due(p_limit integer default 20, p_lease_seconds integer default 300, p_max_age_hours integer default 72)
returns table (event_id uuid, event_type email_event_type, attempt_token uuid, attempt integer)
language plpgsql set search_path = public as $$
#variable_conflict use_column
declare
  r email_outbox%rowtype;
begin
  -- No answer came back for an attempt (server stopped mid-request): Gmail may
  -- or may not have sent it. Never re-send automatically; HR can retry.
  for r in
    select * from email_outbox o
    where o.status = 'processing' and o.lease_expires_at < now()
    for update skip locked
  loop
    update email_outbox o set status = 'failed', attempt_token = null, lease_expires_at = null,
      last_error = 'Outcome unknown: no answer from n8n for this attempt. Check the n8n execution log before retrying.'
    where o.id = r.id returning * into r;
    perform email_log(r, 'outcome_unknown', r.last_error);
  end loop;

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
    where o.status in ('pending', 'retry_scheduled') and o.next_attempt_at <= now()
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
    claimed_at = now()
  from due where o.id = due.id
  returning o.event_id, o.event_type, o.attempt_token, o.retry_count;
end $$;

-- The request never reached n8n (connection refused, DNS, rejected before
-- processing): safe to retry with backoff.
create or replace function email_dispatch_failed(p_event_id uuid, p_token uuid, p_error text)
returns email_status language plpgsql set search_path = public as $$
declare
  r email_outbox%rowtype;
begin
  select * into r from email_outbox where event_id = p_event_id for update;
  if not found or r.status <> 'processing' or r.attempt_token is distinct from p_token then
    return r.status;
  end if;
  perform email_log(r, 'dispatch_failed', p_error);
  return email_schedule_retry(r.id, 'n8n: ' || p_error);
end $$;

-- The workflow's answer: e-mail outcome + Google Sheets outcome.
create or replace function email_record_delivery(
  p_event_id            uuid,
  p_token               uuid,
  p_outcome             text,            -- sent | temporary | permanent
  p_provider_message_id text default null,
  p_error               text default null,
  p_subject             text default null,
  p_template            text default null,
  p_sheets_status       text default 'skipped',  -- synced | failed | skipped
  p_sheets_error        text default null
) returns jsonb
language plpgsql set search_path = public as $$
declare
  r email_outbox%rowtype;
  v_status email_status;
  v_sheets text := case when p_sheets_status in ('synced', 'failed', 'skipped') then p_sheets_status else 'failed' end;
begin
  if p_outcome not in ('sent', 'temporary', 'permanent') then
    raise exception 'outcome must be sent, temporary or permanent' using errcode = 'HR422';
  end if;
  select * into r from email_outbox where event_id = p_event_id for update;
  if not found then
    raise exception 'Unknown e-mail event' using errcode = 'HR404';
  end if;
  if r.status <> 'processing' or r.attempt_token is distinct from p_token then
    return jsonb_build_object('status', r.status, 'duplicate', true);
  end if;

  -- Sheets outcome first (kept even when the e-mail must be retried).
  update email_outbox set
    subject = coalesce(left(p_subject, 300), subject),
    template_name = coalesce(p_template, template_name),
    provider = 'gmail',
    sheets_status = case when r.sync_records then v_sheets else 'skipped' end,
    sheets_error = case when r.sync_records and v_sheets = 'failed' then left(coalesce(p_sheets_error, 'Google Sheets update failed'), 2000) end,
    sheets_synced_at = case when r.sync_records and v_sheets = 'synced' then now() else sheets_synced_at end
  where id = r.id returning * into r;

  if p_outcome = 'sent' then
    update email_outbox set status = 'sent', sent_at = now(), provider_message_id = left(p_provider_message_id, 300),
      attempt_token = null, lease_expires_at = null, last_error = null
    where id = r.id returning * into r;
    v_status := 'sent';
  elsif p_outcome = 'permanent' then
    update email_outbox set status = 'failed', attempt_token = null, lease_expires_at = null,
      last_error = left(coalesce(p_error, 'Permanent delivery failure'), 2000)
    where id = r.id returning * into r;
    v_status := 'failed';
  else
    v_status := email_schedule_retry(r.id, coalesce(p_error, 'Temporary delivery failure'));
    select * into r from email_outbox where id = r.id;
  end if;

  insert into email_logs (outbox_id, event_id, attempt, recipient_email, subject, template_name, delivery_status,
                          provider, provider_message_id, error_message, sent_at, sheets_status, sheets_error)
  values (r.id, r.event_id, r.retry_count, r.recipient_email, r.subject, coalesce(r.template_name, r.event_type::text),
          case p_outcome when 'sent' then 'sent' when 'permanent' then 'failed_permanent' else 'failed_temporary' end::email_delivery_status,
          'gmail', case when p_outcome = 'sent' then left(p_provider_message_id, 300) end,
          case when p_outcome <> 'sent' then left(coalesce(p_error, 'Delivery failure'), 2000) end,
          case when p_outcome = 'sent' then now() end,
          r.sheets_status, r.sheets_error);

  return jsonb_build_object('status', v_status, 'sheets_status', r.sheets_status, 'duplicate', false);
end $$;

-- Result of an HR "Resync records" (Sheets only, no e-mail).
create or replace function email_record_sheets(p_event_id uuid, p_actor uuid, p_sheets_status text, p_sheets_error text default null)
returns text language plpgsql set search_path = public as $$
declare
  r email_outbox%rowtype;
begin
  if not exists (select 1 from profiles where id = p_actor and role in ('hr', 'admin')) then
    raise exception 'Only HR users can resync records' using errcode = 'HR403';
  end if;
  if p_sheets_status not in ('synced', 'failed') then
    raise exception 'sheets status must be synced or failed' using errcode = 'HR422';
  end if;
  select * into r from email_outbox where event_id = p_event_id for update;
  if not found then
    raise exception 'Notification not found' using errcode = 'HR404';
  end if;
  if not r.sync_records then
    raise exception 'This notification does not write Google Sheets records' using errcode = 'HR409';
  end if;
  update email_outbox set sheets_status = p_sheets_status,
    sheets_error = case when p_sheets_status = 'failed' then left(coalesce(p_sheets_error, 'Google Sheets update failed'), 2000) end,
    sheets_synced_at = case when p_sheets_status = 'synced' then now() else sheets_synced_at end
  where id = r.id;
  return p_sheets_status;
end $$;

create or replace function email_outbox_summary()
returns jsonb language sql stable set search_path = public as $$
  select jsonb_build_object(
    'pending',         count(*) filter (where status = 'pending'),
    'processing',      count(*) filter (where status = 'processing'),
    'retry_scheduled', count(*) filter (where status = 'retry_scheduled'),
    'sent',            count(*) filter (where status = 'sent'),
    'failed',          count(*) filter (where status = 'failed'),
    'skipped',         count(*) filter (where status = 'skipped'),
    'sheets_failed',   count(*) filter (where sheets_status = 'failed'))
  from email_outbox;
$$;


-- -----------------------------------------------------------------------------
-- 3. SECURITY
-- -----------------------------------------------------------------------------
do $$
declare f text;
begin
  foreach f in array array[
    'email_claim_due(integer, integer, integer)',
    'email_dispatch_failed(uuid, uuid, text)',
    'email_record_delivery(uuid, uuid, text, text, text, text, text, text, text)',
    'email_record_sheets(uuid, uuid, text, text)',
    'email_outbox_summary()'
  ] loop
    execute format('revoke execute on function %s from public, anon, authenticated', f);
    execute format('grant execute on function %s to service_role', f);
  end loop;
end $$;
revoke execute on function trg_outbox_sync_records() from public, anon, authenticated;

commit;
