-- =============================================================================
--  HireWise — Migration 0012: Candidate AI resume analysis & job matching
--
--  Run ONCE in the Supabase SQL Editor, after 0011. Single transaction.
--
--  Purely additive: one new table, its indexes, trigger and policies.
--  No existing table, column, policy, grant or function is changed.
--
--  What it does
--    resume_analyses — one row per analysis run of a candidate's resume:
--      • a snapshot of the details read from the resume (the candidate's own data)
--      • the resume-quality report and improvement suggestions
--      • job matches against the published jobs at the time of the run
--    Rows are history: a reanalysis inserts a new row, so candidates can see
--    how their resume improved over time.
--
--  Access (Row Level Security)
--    • candidates: SELECT their own rows only (candidate_id = current_candidate_id())
--    • HR / admin: SELECT (consistent with HR's existing access to candidate data)
--    • interviewers / anonymous users: no access
--    • writes: the server only (service_role), after verifying the session
--
--  Rollback: see the commented block at the end of this file.
-- =============================================================================

begin;

create table if not exists resume_analyses (
  analysis_id        uuid primary key default gen_random_uuid(),
  candidate_id       uuid not null references candidates (candidate_id) on delete cascade,
  -- The resume version analysed. Kept (as null) if that version is deleted later;
  -- the file name preserves what was analysed.
  resume_id          uuid references candidate_resumes (resume_id) on delete set null,
  parsing_id         uuid references resume_parsing_results (parsing_id) on delete set null,
  resume_file_name   text not null,
  status             text not null default 'processing'
                       check (status in ('processing', 'completed', 'failed')),
  overall_score      numeric(5,2) check (overall_score between 0 and 100),
  extracted          jsonb check (extracted is null or jsonb_typeof(extracted) = 'object'),
  quality            jsonb check (quality is null or jsonb_typeof(quality) = 'object'),
  -- Job matching can fail on its own without losing the quality report.
  match_status       text check (match_status in ('completed', 'failed', 'no_jobs')),
  matches            jsonb check (matches is null or jsonb_typeof(matches) = 'array'),
  match_error        text,
  jobs_compared      integer check (jobs_compared >= 0),
  jobs_available     integer check (jobs_available >= 0),
  jobs_fingerprint   text,
  matched_at         timestamptz,
  model_name         text,
  analysis_version   text not null,
  error_code         text,
  error_message      text,
  requested_by       uuid references auth.users (id) on delete set null,
  created_at         timestamptz not null default now(),
  completed_at       timestamptz,
  updated_at         timestamptz not null default now(),
  constraint chk_analysis_state check (
       (status = 'completed' and overall_score is not null and quality is not null and extracted is not null)
    or (status = 'failed' and error_message is not null)
    or status = 'processing')
);

create index if not exists idx_analyses_candidate on resume_analyses (candidate_id, created_at desc);
create index if not exists idx_analyses_resume    on resume_analyses (resume_id, created_at desc);
-- Duplicate-request guard: one analysis in flight per candidate.
create unique index if not exists uq_analysis_in_flight
  on resume_analyses (candidate_id) where status = 'processing';

drop trigger if exists set_updated_at on resume_analyses;
create trigger set_updated_at before update on resume_analyses
  for each row execute function trg_set_updated_at();

alter table resume_analyses enable row level security;

drop policy if exists "candidate read own" on resume_analyses;
create policy "candidate read own" on resume_analyses
  for select to authenticated
  using (candidate_id = current_candidate_id());

drop policy if exists "hr read" on resume_analyses;
create policy "hr read" on resume_analyses
  for select to authenticated
  using (is_hr());

revoke all on resume_analyses from anon, authenticated;
grant select on resume_analyses to authenticated;
grant all on resume_analyses to service_role;

commit;

-- -----------------------------------------------------------------------------
-- ROLLBACK (run manually only if this feature must be removed; deletes the
-- analysis history and nothing else):
--
--   begin;
--   drop table if exists resume_analyses;
--   commit;
-- -----------------------------------------------------------------------------
