-- =============================================================================
--  HireWise — Migration 0004: Phase 4 (AI resume parsing & screening)
--
--  Run ONCE in the Supabase SQL Editor, after 0003. Single transaction.
--
--  What it does
--    1. resume_parsing_results  — one row per parsing attempt of a resume
--       version (retries reuse the failed row; no concurrent duplicates)
--    2. resume_parsing_reviews  — HR's approve/reject decision + approved data
--    3. resume_screenings       — immutable, versioned job-match results with a
--       snapshot of the exact job configuration and resume used
--    4. apply_parsed_profile()  — applies HR-approved data to the profile
--       atomically, skipping duplicates, never touching unselected fields
--    5. ai_screening_summary()  — counters for the HR dashboard
--    6. Row Level Security (HR only; candidates never see AI assessments)
-- =============================================================================

begin;

-- -----------------------------------------------------------------------------
-- 1. ENUMS
-- -----------------------------------------------------------------------------
do $$ begin
  create type parsing_status as enum ('pending', 'processing', 'completed', 'failed', 'review_required');
exception when duplicate_object then null; end $$;

do $$ begin
  create type parsing_review_status as enum ('approved', 'rejected');
exception when duplicate_object then null; end $$;

do $$ begin
  create type screening_status as enum ('pending', 'processing', 'completed', 'failed');
exception when duplicate_object then null; end $$;

do $$ begin
  create type match_recommendation as enum ('strong_match', 'potential_match', 'low_match');
exception when duplicate_object then null; end $$;


-- -----------------------------------------------------------------------------
-- 2. RESUME PARSING RESULTS
-- -----------------------------------------------------------------------------
create table if not exists resume_parsing_results (
  parsing_id        uuid primary key default gen_random_uuid(),
  candidate_id      uuid not null references candidates (candidate_id) on delete cascade,
  -- The resume version parsed. Kept (as null) if that version is later deleted;
  -- the file name below preserves what was parsed.
  resume_id         uuid references candidate_resumes (resume_id) on delete set null,
  resume_file_name  text not null,
  status            parsing_status not null default 'pending',
  extracted_data    jsonb,
  error_code        text,
  error_message     text,
  model_name        text,
  prompt_version    text,
  attempt_count     integer not null default 0 check (attempt_count >= 0),
  started_at        timestamptz,
  completed_at      timestamptz,
  last_attempt_at   timestamptz,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now(),
  constraint chk_parsing_data check (extracted_data is null or jsonb_typeof(extracted_data) = 'object'),
  -- Successful states always carry validated data; failures carry a reason.
  constraint chk_parsing_state check (
       (status in ('review_required', 'completed') and extracted_data is not null)
    or (status = 'failed' and error_message is not null)
    or status in ('pending', 'processing'))
);
create index if not exists idx_parsing_candidate on resume_parsing_results (candidate_id, created_at desc);
create index if not exists idx_parsing_resume    on resume_parsing_results (resume_id, created_at desc);
create index if not exists idx_parsing_status    on resume_parsing_results (status);
-- Duplicate-request guard: one in-flight parse per resume version.
create unique index if not exists uq_parsing_in_flight
  on resume_parsing_results (resume_id) where status in ('pending', 'processing');

drop trigger if exists set_updated_at on resume_parsing_results;
create trigger set_updated_at before update on resume_parsing_results
  for each row execute function trg_set_updated_at();


-- -----------------------------------------------------------------------------
-- 3. PARSING REVIEWS (HR decision on extracted data)
-- -----------------------------------------------------------------------------
create table if not exists resume_parsing_reviews (
  review_id         uuid primary key default gen_random_uuid(),
  parsing_id        uuid not null unique references resume_parsing_results (parsing_id) on delete cascade,
  candidate_id      uuid not null references candidates (candidate_id) on delete cascade,
  reviewed_by       uuid references profiles (id) on delete set null,  -- set once HR sign-in exists
  reviewer_label    text not null default 'hr',
  review_status     parsing_review_status not null,
  approved_data     jsonb,
  applied_sections  text[] not null default '{}',
  apply_summary     jsonb,
  reviewed_at       timestamptz not null default now(),
  created_at        timestamptz not null default now(),
  constraint chk_review_data check (review_status = 'rejected' or approved_data is not null)
);
create index if not exists idx_reviews_candidate on resume_parsing_reviews (candidate_id);


-- -----------------------------------------------------------------------------
-- 4. RESUME SCREENINGS (history — never overwritten)
-- -----------------------------------------------------------------------------
create table if not exists resume_screenings (
  screening_id               uuid primary key default gen_random_uuid(),
  candidate_id               uuid not null references candidates (candidate_id) on delete cascade,
  -- Job / resume / parsing may be deleted later; the snapshots keep the record meaningful.
  job_id                     uuid references jobs (job_id) on delete set null,
  resume_id                  uuid references candidate_resumes (resume_id) on delete set null,
  parsing_id                 uuid references resume_parsing_results (parsing_id) on delete set null,
  status                     screening_status not null default 'pending',
  overall_match_score        numeric(5,2) check (overall_match_score between 0 and 100),
  -- Criterion scores: NULL means "not assessable from the available evidence".
  technical_skills_score     numeric(5,2) check (technical_skills_score between 0 and 100),
  experience_score           numeric(5,2) check (experience_score between 0 and 100),
  education_score            numeric(5,2) check (education_score between 0 and 100),
  projects_score             numeric(5,2) check (projects_score between 0 and 100),
  evidence_coverage          numeric(5,2) check (evidence_coverage between 0 and 100),
  matching_skills            jsonb not null default '[]'::jsonb check (jsonb_typeof(matching_skills) = 'array'),
  missing_skills             jsonb not null default '[]'::jsonb check (jsonb_typeof(missing_skills) = 'array'),
  analysis                   jsonb check (analysis is null or jsonb_typeof(analysis) = 'object'),
  recommendation             match_recommendation,
  recommendation_reason      text,
  model_name                 text,
  screening_version          text not null,
  job_configuration_snapshot jsonb not null check (jsonb_typeof(job_configuration_snapshot) = 'object'),
  resume_file_name           text,
  error_code                 text,
  error_message              text,
  created_at                 timestamptz not null default now(),
  completed_at               timestamptz,
  constraint chk_screening_state check (
       (status = 'completed' and overall_match_score is not null and recommendation is not null and analysis is not null)
    or (status = 'failed' and error_message is not null)
    or status in ('pending', 'processing'))
);
create index if not exists idx_screenings_candidate on resume_screenings (candidate_id, created_at desc);
create index if not exists idx_screenings_job       on resume_screenings (job_id, created_at desc);
create index if not exists idx_screenings_status    on resume_screenings (status);
create index if not exists idx_screenings_created   on resume_screenings (created_at desc);
-- Duplicate-request guard: one in-flight screening per candidate × job.
create unique index if not exists uq_screening_in_flight
  on resume_screenings (candidate_id, job_id) where status in ('pending', 'processing');

-- Finished screenings are history: no edits, no status changes.
create or replace function trg_screening_immutable()
returns trigger language plpgsql
set search_path = public
as $$
declare
  refs constant text[] := array['job_id', 'resume_id', 'parsing_id'];
begin
  if old.status in ('completed', 'failed') then
    -- The only permitted change: a referenced job/resume/parsing row was
    -- deleted and the FK (ON DELETE SET NULL) clears the link. The snapshot
    -- columns keep the record meaningful.
    if (to_jsonb(new) - refs) is distinct from (to_jsonb(old) - refs)
       or (new.job_id     is not null and new.job_id     is distinct from old.job_id)
       or (new.resume_id  is not null and new.resume_id  is distinct from old.resume_id)
       or (new.parsing_id is not null and new.parsing_id is distinct from old.parsing_id) then
      raise exception 'Screening results are kept as history and cannot be changed — run a new screening instead'
        using errcode = 'HR409';
    end if;
  end if;
  return new;
end $$;

drop trigger if exists screening_immutable on resume_screenings;
create trigger screening_immutable before update on resume_screenings
  for each row execute function trg_screening_immutable();


-- -----------------------------------------------------------------------------
-- 5. APPLY HR-APPROVED PARSED DATA (atomic)
--    p_rows: { personal: {...} | null, summary: {...} | null,
--              skills: [...], education: [...], experience: [...],
--              projects: [...], certifications: [...] }
--    Rows arrive already validated by the app with the Phase 3 schemas.
--    Only keys present (and non-null) are applied; list items that duplicate
--    existing records are skipped. Returns per-section counts.
-- -----------------------------------------------------------------------------
create or replace function apply_parsed_profile(
  p_parsing_id     uuid,
  p_approved_data  jsonb,
  p_rows           jsonb,
  p_sections       text[]
) returns jsonb
language plpgsql
set search_path = public
as $$
declare
  v_parsing    resume_parsing_results%rowtype;
  v_cid        uuid;
  v_counts     jsonb := '{}'::jsonb;
  v_n          integer;
begin
  select * into v_parsing from resume_parsing_results where parsing_id = p_parsing_id for update;
  if not found then
    raise exception 'Parsing result not found' using errcode = 'HR404';
  end if;
  if v_parsing.status <> 'review_required' then
    raise exception 'This extraction has already been reviewed (status: %)', v_parsing.status using errcode = 'HR409';
  end if;
  v_cid := v_parsing.candidate_id;

  if 'personal' = any (p_sections) and p_rows ? 'personal' and jsonb_typeof(p_rows -> 'personal') = 'object' then
    update candidates c set
      full_name             = coalesce(nullif(p_rows -> 'personal' ->> 'full_name', ''), c.full_name),
      phone                 = case when p_rows -> 'personal' ? 'phone' then nullif(p_rows -> 'personal' ->> 'phone', '') else c.phone end,
      location              = coalesce(p_rows -> 'personal' ->> 'location', c.location),
      professional_headline = coalesce(p_rows -> 'personal' ->> 'professional_headline', c.professional_headline)
    where c.candidate_id = v_cid;
    v_counts := v_counts || jsonb_build_object('personal', 1);
  end if;

  if 'summary' = any (p_sections) and p_rows ? 'summary' and jsonb_typeof(p_rows -> 'summary') = 'object' then
    update candidates c set
      professional_summary = coalesce(p_rows -> 'summary' ->> 'professional_summary', c.professional_summary),
      career_objective     = coalesce(p_rows -> 'summary' ->> 'career_objective', c.career_objective)
    where c.candidate_id = v_cid;
    v_counts := v_counts || jsonb_build_object('summary', 1);
  end if;

  if 'skills' = any (p_sections) then
    insert into candidate_skills (candidate_id, skill_name, category)
    select distinct on (lower(x.skill_name)) v_cid, x.skill_name, x.category::skill_category
    from jsonb_to_recordset(coalesce(p_rows -> 'skills', '[]')) as x(skill_name text, category text)
    where not exists (select 1 from candidate_skills s where s.candidate_id = v_cid and lower(s.skill_name) = lower(x.skill_name))
    on conflict do nothing;
    get diagnostics v_n = row_count;
    v_counts := v_counts || jsonb_build_object('skills', v_n);
  end if;

  if 'education' = any (p_sections) then
    insert into candidate_education (candidate_id, level, degree, institution, field_of_study, start_date, end_date, grade)
    select v_cid, x.level::education_level, x.degree, x.institution, coalesce(x.field_of_study, ''), x.start_date, x.end_date, coalesce(x.grade, '')
    from jsonb_to_recordset(coalesce(p_rows -> 'education', '[]'))
      as x(level text, degree text, institution text, field_of_study text, start_date date, end_date date, grade text)
    where not exists (select 1 from candidate_education e
                      where e.candidate_id = v_cid and lower(e.degree) = lower(x.degree) and lower(e.institution) = lower(x.institution));
    get diagnostics v_n = row_count;
    v_counts := v_counts || jsonb_build_object('education', v_n);
  end if;

  if 'experience' = any (p_sections) then
    insert into candidate_experience (candidate_id, company_name, job_title, employment_type, start_date, end_date, currently_working, description)
    select v_cid, x.company_name, x.job_title, x.employment_type, x.start_date, x.end_date, x.currently_working, coalesce(x.description, '')
    from jsonb_to_recordset(coalesce(p_rows -> 'experience', '[]'))
      as x(company_name text, job_title text, employment_type text, start_date date, end_date date, currently_working boolean, description text)
    where not exists (select 1 from candidate_experience e
                      where e.candidate_id = v_cid and lower(e.company_name) = lower(x.company_name)
                        and lower(e.job_title) = lower(x.job_title) and e.start_date = x.start_date);
    get diagnostics v_n = row_count;
    v_counts := v_counts || jsonb_build_object('experience', v_n);
  end if;

  if 'projects' = any (p_sections) then
    insert into candidate_projects (candidate_id, project_name, description, technologies, project_url)
    select v_cid, x.project_name, coalesce(x.description, ''),
           coalesce((select array_agg(t) from jsonb_array_elements_text(x.technologies) t), '{}'), x.project_url
    from jsonb_to_recordset(coalesce(p_rows -> 'projects', '[]'))
      as x(project_name text, description text, technologies jsonb, project_url text)
    where not exists (select 1 from candidate_projects p where p.candidate_id = v_cid and lower(p.project_name) = lower(x.project_name));
    get diagnostics v_n = row_count;
    v_counts := v_counts || jsonb_build_object('projects', v_n);
  end if;

  if 'certifications' = any (p_sections) then
    insert into candidate_certifications (candidate_id, certification_name, issuing_organization, issue_date, credential_url)
    select v_cid, x.certification_name, x.issuing_organization, x.issue_date, x.credential_url
    from jsonb_to_recordset(coalesce(p_rows -> 'certifications', '[]'))
      as x(certification_name text, issuing_organization text, issue_date date, credential_url text)
    where not exists (select 1 from candidate_certifications c
                      where c.candidate_id = v_cid and lower(c.certification_name) = lower(x.certification_name)
                        and lower(c.issuing_organization) = lower(x.issuing_organization));
    get diagnostics v_n = row_count;
    v_counts := v_counts || jsonb_build_object('certifications', v_n);
  end if;

  insert into resume_parsing_reviews (parsing_id, candidate_id, review_status, approved_data, applied_sections, apply_summary)
  values (p_parsing_id, v_cid, 'approved', p_approved_data, p_sections, v_counts);

  update resume_parsing_results set status = 'completed' where parsing_id = p_parsing_id;
  return v_counts;
end $$;

create or replace function reject_parsed_profile(p_parsing_id uuid)
returns void
language plpgsql
set search_path = public
as $$
declare v_parsing resume_parsing_results%rowtype;
begin
  select * into v_parsing from resume_parsing_results where parsing_id = p_parsing_id for update;
  if not found then
    raise exception 'Parsing result not found' using errcode = 'HR404';
  end if;
  if v_parsing.status <> 'review_required' then
    raise exception 'This extraction has already been reviewed (status: %)', v_parsing.status using errcode = 'HR409';
  end if;
  insert into resume_parsing_reviews (parsing_id, candidate_id, review_status)
  values (p_parsing_id, v_parsing.candidate_id, 'rejected');
  update resume_parsing_results set status = 'completed' where parsing_id = p_parsing_id;
end $$;


-- -----------------------------------------------------------------------------
-- 6. DASHBOARD COUNTERS
--    Resume state = its latest parsing attempt (no attempt yet = pending).
-- -----------------------------------------------------------------------------
create or replace function ai_screening_summary()
returns jsonb
language sql
stable
set search_path = public
as $$
  with latest as (
    select distinct on (r.resume_id) r.resume_id, p.status
    from candidate_resumes r
    left join resume_parsing_results p on p.resume_id = r.resume_id
    order by r.resume_id, p.created_at desc nulls last
  )
  select jsonb_build_object(
    'resumes_total',           (select count(*) from latest),
    'parsing_pending',         (select count(*) from latest where status is null or status in ('pending', 'processing')),
    'parsing_review_required', (select count(*) from latest where status = 'review_required'),
    'parsing_completed',       (select count(*) from latest where status in ('completed', 'review_required')),
    'parsing_failed',          (select count(*) from latest where status = 'failed'),
    'screenings_total',        (select count(*) from resume_screenings),
    'screenings_completed',    (select count(*) from resume_screenings where status = 'completed'),
    'screenings_pending',      (select count(*) from resume_screenings where status in ('pending', 'processing')),
    'screenings_failed',       (select count(*) from resume_screenings where status = 'failed'),
    'candidates_screened',     (select count(distinct candidate_id) from resume_screenings where status = 'completed')
  );
$$;


-- -----------------------------------------------------------------------------
-- 7. ROW LEVEL SECURITY & GRANTS
--    AI assessments are HR data: candidates have no access.
--    The Next.js HR area uses service_role until HR sign-in exists.
-- -----------------------------------------------------------------------------
do $$
declare t text;
begin
  foreach t in array array['resume_parsing_results', 'resume_parsing_reviews', 'resume_screenings'] loop
    execute format('alter table %I enable row level security', t);
    execute format('drop policy if exists "hr manage" on %I', t);
    execute format('create policy "hr manage" on %I for all to authenticated using (is_hr()) with check (is_hr())', t);
    execute format('revoke all on %I from anon', t);
    execute format('grant select, insert, update on %I to authenticated', t);
    execute format('grant all on %I to service_role', t);
  end loop;
end $$;

revoke execute on function apply_parsed_profile(uuid, jsonb, jsonb, text[]) from public, anon, authenticated;
revoke execute on function reject_parsed_profile(uuid) from public, anon, authenticated;
revoke execute on function ai_screening_summary() from public, anon, authenticated;
grant execute on function apply_parsed_profile(uuid, jsonb, jsonb, text[]) to service_role;
grant execute on function reject_parsed_profile(uuid) to service_role;
grant execute on function ai_screening_summary() to service_role;

commit;
