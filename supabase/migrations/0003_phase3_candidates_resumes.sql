-- =============================================================================
--  HireWise — Migration 0003: Phase 3 (candidate management & resumes)
--
--  Run ONCE in the Supabase SQL Editor, after 0002. Single transaction.
--
--  What it does
--    1. Extends the existing `candidates` table (applications already point
--       at it) with account link, profile fields and an active/inactive status
--    2. Profile section tables: education, experience, skills, projects,
--       certifications (1 candidate : N rows each, cascade on delete)
--    3. candidate_resumes: versioned resume metadata, exactly one primary
--    4. Integrity triggers: primary-resume bookkeeping, profile "last updated",
--       protected columns, no deleting candidates who have applications
--    5. Ownership helpers: current_candidate_id(), claim_candidate_profile()
--    6. Read models: candidates_overview, candidate_profile_activity,
--       candidate_stats()
--    7. Row Level Security for candidates (own rows) and HR (is_hr())
--    8. Private storage buckets + storage.objects policies
-- =============================================================================

begin;

-- -----------------------------------------------------------------------------
-- 1. CANDIDATES (extend, don't duplicate)
-- -----------------------------------------------------------------------------
do $$ begin
  create type candidate_status as enum ('active', 'inactive');
exception when duplicate_object then null; end $$;

-- Self-registered candidates may not have a phone number yet.
alter table candidates alter column phone drop not null;

alter table candidates
  add column if not exists user_id               uuid unique references profiles (id) on delete set null,
  add column if not exists location              text not null default '',
  add column if not exists profile_picture_path  text,
  add column if not exists professional_headline text not null default '',
  add column if not exists professional_summary  text not null default '',
  add column if not exists career_objective      text not null default '',
  add column if not exists status                candidate_status not null default 'active';

alter table candidates
  add constraint chk_candidates_text_lengths check (
        length(location)              <= 120
    and length(professional_headline) <= 160
    and length(professional_summary)  <= 5000
    and length(career_objective)      <= 2000);

create index if not exists idx_candidates_created_at on candidates (created_at desc);
create index if not exists idx_candidates_name       on candidates (lower(full_name));
create index if not exists idx_candidates_status     on candidates (status);


-- -----------------------------------------------------------------------------
-- 2. PROFILE SECTIONS
-- -----------------------------------------------------------------------------
do $$ begin
  -- Declared lowest → highest so max(level) gives the highest qualification.
  create type education_level as enum
    ('other', 'high_school', 'diploma', 'associate', 'bachelor', 'master', 'doctorate');
exception when duplicate_object then null; end $$;

do $$ begin
  create type skill_category as enum ('technical', 'soft', 'tool', 'language', 'other');
exception when duplicate_object then null; end $$;

create table if not exists candidate_education (
  education_id    uuid primary key default gen_random_uuid(),
  candidate_id    uuid not null references candidates (candidate_id) on delete cascade,
  level           education_level not null default 'bachelor',
  degree          text not null check (length(btrim(degree)) between 1 and 150),
  institution     text not null check (length(btrim(institution)) between 1 and 150),
  field_of_study  text not null default '' check (length(field_of_study) <= 150),
  start_date      date,
  end_date        date,
  grade           text not null default '' check (length(grade) <= 30),
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  constraint chk_education_dates check (start_date is null or end_date is null or end_date >= start_date)
);
create index if not exists idx_education_candidate on candidate_education (candidate_id);

create table if not exists candidate_experience (
  experience_id      uuid primary key default gen_random_uuid(),
  candidate_id       uuid not null references candidates (candidate_id) on delete cascade,
  company_name       text not null check (length(btrim(company_name)) between 1 and 150),
  job_title          text not null check (length(btrim(job_title)) between 1 and 150),
  employment_type    text not null default 'Full-time'
                       check (employment_type in ('Full-time', 'Part-time', 'Contract', 'Internship', 'Freelance', 'Temporary')),
  start_date         date not null,
  end_date           date,
  currently_working  boolean not null default false,
  description        text not null default '' check (length(description) <= 5000),
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now(),
  -- Current roles have no end date; past roles need one, on/after the start.
  constraint chk_experience_dates check (
       (currently_working and end_date is null)
    or (not currently_working and end_date is not null and end_date >= start_date))
);
create index if not exists idx_experience_candidate on candidate_experience (candidate_id);

create table if not exists candidate_skills (
  skill_id      uuid primary key default gen_random_uuid(),
  candidate_id  uuid not null references candidates (candidate_id) on delete cascade,
  skill_name    text not null check (length(btrim(skill_name)) between 1 and 60 and skill_name = btrim(skill_name)),
  category      skill_category not null default 'technical',
  created_at    timestamptz not null default now()
);
create unique index if not exists uq_candidate_skill on candidate_skills (candidate_id, lower(skill_name));
create index if not exists idx_skills_name on candidate_skills (lower(skill_name));

create table if not exists candidate_projects (
  project_id     uuid primary key default gen_random_uuid(),
  candidate_id   uuid not null references candidates (candidate_id) on delete cascade,
  project_name   text not null check (length(btrim(project_name)) between 1 and 150),
  description    text not null default '' check (length(description) <= 3000),
  technologies   text[] not null default '{}' check (cardinality(technologies) <= 20),
  project_url    text check (project_url is null or project_url ~* '^https?://'),
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now()
);
create index if not exists idx_projects_candidate on candidate_projects (candidate_id);

create table if not exists candidate_certifications (
  certification_id      uuid primary key default gen_random_uuid(),
  candidate_id          uuid not null references candidates (candidate_id) on delete cascade,
  certification_name    text not null check (length(btrim(certification_name)) between 1 and 150),
  issuing_organization  text not null check (length(btrim(issuing_organization)) between 1 and 150),
  issue_date            date,
  credential_url        text check (credential_url is null or credential_url ~* '^https?://'),
  created_at            timestamptz not null default now(),
  updated_at            timestamptz not null default now()
);
create index if not exists idx_certifications_candidate on candidate_certifications (candidate_id);


-- -----------------------------------------------------------------------------
-- 3. RESUMES (metadata; files live in the private `candidate-resumes` bucket)
-- -----------------------------------------------------------------------------
create table if not exists candidate_resumes (
  resume_id           uuid primary key default gen_random_uuid(),
  candidate_id        uuid not null references candidates (candidate_id) on delete cascade,
  original_file_name  text not null check (length(original_file_name) between 1 and 255),
  storage_path        text not null unique,
  file_type           text not null check (file_type in (
                        'application/pdf',
                        'application/vnd.openxmlformats-officedocument.wordprocessingml.document')),
  file_size           integer not null check (file_size between 1 and 5242880),
  is_primary          boolean not null default false,
  uploaded_at         timestamptz not null default now(),
  -- Files must sit in the candidate's own folder: <candidate_id>/<file>
  constraint chk_resume_path check (storage_path like candidate_id::text || '/%')
);
-- At most one primary resume per candidate.
create unique index if not exists uq_primary_resume on candidate_resumes (candidate_id) where is_primary;
create index if not exists idx_resumes_candidate on candidate_resumes (candidate_id, uploaded_at desc);


-- -----------------------------------------------------------------------------
-- 4. INTEGRITY TRIGGERS
-- -----------------------------------------------------------------------------

-- 4a. updated_at on the section tables
do $$
declare t text;
begin
  foreach t in array array['candidate_education', 'candidate_experience', 'candidate_projects', 'candidate_certifications'] loop
    execute format('drop trigger if exists set_updated_at on %I', t);
    execute format('create trigger set_updated_at before update on %I for each row execute function trg_set_updated_at()', t);
  end loop;
end $$;

-- 4b. Any section change bumps the candidate's "last updated" timestamp.
create or replace function trg_touch_candidate()
returns trigger language plpgsql
set search_path = public  -- also fired from SECURITY DEFINER helpers with an empty search_path
as $$
begin
  update candidates set updated_at = now()
  where candidate_id = coalesce(new.candidate_id, old.candidate_id);
  return null;
end $$;

do $$
declare t text;
begin
  foreach t in array array['candidate_education', 'candidate_experience', 'candidate_skills',
                           'candidate_projects', 'candidate_certifications', 'candidate_resumes'] loop
    execute format('drop trigger if exists touch_candidate on %I', t);
    execute format('create trigger touch_candidate after insert or update or delete on %I for each row execute function trg_touch_candidate()', t);
  end loop;
end $$;

-- 4c. Primary resume bookkeeping: first upload becomes primary; a new
--     primary demotes the old one; deleting the primary promotes the newest.
create or replace function trg_resume_primary_insert()
returns trigger language plpgsql
set search_path = public  -- also fired from SECURITY DEFINER helpers with an empty search_path
as $$
begin
  if not exists (select 1 from candidate_resumes where candidate_id = new.candidate_id) then
    new.is_primary := true;
  elsif new.is_primary then
    update candidate_resumes set is_primary = false
    where candidate_id = new.candidate_id and is_primary;
  end if;
  return new;
end $$;

drop trigger if exists resume_primary_insert on candidate_resumes;
create trigger resume_primary_insert before insert on candidate_resumes
  for each row execute function trg_resume_primary_insert();

create or replace function trg_resume_primary_delete()
returns trigger language plpgsql
set search_path = public  -- also fired from SECURITY DEFINER helpers with an empty search_path
as $$
begin
  if old.is_primary then
    update candidate_resumes set is_primary = true
    where resume_id = (
      select resume_id from candidate_resumes
      where candidate_id = old.candidate_id
      order by uploaded_at desc limit 1);
  end if;
  return null;
end $$;

drop trigger if exists resume_primary_delete on candidate_resumes;
create trigger resume_primary_delete after delete on candidate_resumes
  for each row execute function trg_resume_primary_delete();

-- 4d. Candidates editing their own row cannot change account/HR-owned columns.
create or replace function trg_candidate_protect_columns()
returns trigger language plpgsql
set search_path = public  -- also fired from SECURITY DEFINER helpers with an empty search_path
as $$
begin
  -- current_user is the role executing the statement: 'authenticated' for API
  -- calls, the owner inside SECURITY DEFINER helpers such as claim_candidate_profile().
  if current_user = 'authenticated' and not public.is_hr() then
    if new.email   is distinct from old.email
       or new.user_id is distinct from old.user_id
       or new.status  is distinct from old.status then
      raise exception 'Email, account link and status can only be changed by HR'
        using errcode = 'HR403';
    end if;
  end if;
  return new;
end $$;

drop trigger if exists candidate_protect_columns on candidates;
create trigger candidate_protect_columns before update on candidates
  for each row execute function trg_candidate_protect_columns();

-- 4e. Candidates with applications are kept (applications reference them);
--     HR marks them inactive instead of deleting.
create or replace function trg_candidate_delete_guard()
returns trigger language plpgsql
set search_path = public  -- also fired from SECURITY DEFINER helpers with an empty search_path
as $$
begin
  if exists (select 1 from applications where candidate_id = old.candidate_id) then
    raise exception 'This candidate has job applications and cannot be deleted — mark them inactive instead'
      using errcode = 'HR409';
  end if;
  return old;
end $$;

drop trigger if exists candidate_delete_guard on candidates;
create trigger candidate_delete_guard before delete on candidates
  for each row execute function trg_candidate_delete_guard();


-- -----------------------------------------------------------------------------
-- 5. OWNERSHIP HELPERS
-- -----------------------------------------------------------------------------

-- The signed-in user's candidate id (null for HR or anonymous users).
create or replace function current_candidate_id()
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select candidate_id from public.candidates where user_id = auth.uid();
$$;

-- Links the signed-in account to its candidate profile, creating one if needed.
-- An existing (e.g. HR-created or applied-before-signup) profile is linked only
-- when the account's email address has been confirmed.
create or replace function claim_candidate_profile()
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid       uuid := auth.uid();
  v_email     text;
  v_confirmed timestamptz;
  v_name      text;
  v_id        uuid;
begin
  if v_uid is null then
    raise exception 'Sign in required' using errcode = 'HR401';
  end if;

  select candidate_id into v_id from public.candidates where user_id = v_uid;
  if v_id is not null then return v_id; end if;

  select lower(u.email), u.email_confirmed_at,
         coalesce(nullif(btrim(u.raw_user_meta_data ->> 'full_name'), ''), split_part(u.email, '@', 1))
    into v_email, v_confirmed, v_name
  from auth.users u where u.id = v_uid;

  insert into public.profiles (id, email, full_name)
  values (v_uid, v_email, left(v_name, 120))
  on conflict (id) do nothing;

  if exists (select 1 from public.profiles where id = v_uid and role <> 'candidate') then
    raise exception 'Only candidate accounts have a candidate profile' using errcode = 'HR403';
  end if;

  if v_confirmed is not null then
    update public.candidates set user_id = v_uid
    where email = v_email and user_id is null
    returning candidate_id into v_id;
    if v_id is not null then return v_id; end if;
  end if;

  if exists (select 1 from public.candidates where email = v_email) then
    raise exception 'A candidate profile already exists for this email. Confirm your email address, or contact HR.'
      using errcode = 'HR409';
  end if;

  insert into public.candidates (user_id, full_name, email)
  values (v_uid, case when length(v_name) >= 2 then left(v_name, 120) else 'New candidate' end, v_email)
  returning candidate_id into v_id;
  return v_id;
end $$;

-- Make a resume the primary one (RLS applies: security invoker).
create or replace function set_primary_resume(p_resume_id uuid)
returns void
language plpgsql
as $$
declare v_candidate uuid;
begin
  select candidate_id into v_candidate from candidate_resumes where resume_id = p_resume_id;
  if v_candidate is null then
    raise exception 'Resume not found' using errcode = 'HR404';
  end if;
  update candidate_resumes set is_primary = false where candidate_id = v_candidate and is_primary;
  update candidate_resumes set is_primary = true  where resume_id = p_resume_id;
end $$;


-- -----------------------------------------------------------------------------
-- 6. READ MODELS
-- -----------------------------------------------------------------------------

-- One row per candidate with the derived columns the HR list filters on.
drop view if exists candidates_overview;
create view candidates_overview
with (security_invoker = true) as
select
  c.candidate_id, c.user_id, c.full_name, c.email, c.phone, c.location,
  c.professional_headline, c.status, c.profile_picture_path, c.created_at, c.updated_at,
  ed.highest_level,
  ed.highest_degree,
  coalesce(ex.total_months, 0)          as total_experience_months,
  coalesce(sk.technical_skills, '{}')   as technical_skills,
  coalesce(sk.skills_search, '')        as skills_search,
  coalesce(rs.resume_count, 0)          as resume_count,
  coalesce(rs.resume_count, 0) > 0      as has_resume,
  coalesce(ap.application_count, 0)     as application_count
from candidates c
left join lateral (
  select e.level as highest_level, e.degree as highest_degree
  from candidate_education e
  where e.candidate_id = c.candidate_id
  order by e.level desc, e.end_date desc nulls first
  limit 1
) ed on true
left join lateral (
  -- Sum of role durations in whole months (overlapping roles are counted twice).
  select sum(greatest(0,
           (extract(year  from age(coalesce(x.end_date, current_date), x.start_date)) * 12
          + extract(month from age(coalesce(x.end_date, current_date), x.start_date)))))::integer as total_months
  from candidate_experience x
  where x.candidate_id = c.candidate_id
) ex on true
left join lateral (
  select array_agg(s.skill_name order by s.created_at) filter (where s.category = 'technical') as technical_skills,
         lower(string_agg(s.skill_name, ' | '))                                               as skills_search
  from candidate_skills s
  where s.candidate_id = c.candidate_id
) sk on true
left join lateral (
  select count(*)::integer as resume_count from candidate_resumes r where r.candidate_id = c.candidate_id
) rs on true
left join lateral (
  select count(*)::integer as application_count from applications a where a.candidate_id = c.candidate_id
) ap on true;

-- Latest changes across a candidate's profile sections (real timestamps).
drop view if exists candidate_profile_activity;
create view candidate_profile_activity
with (security_invoker = true) as
          select candidate_id, 'education'::text     as section, degree || ' · ' || institution           as label, updated_at   as changed_at from candidate_education
union all select candidate_id, 'experience',             job_title || ' · ' || company_name,                         updated_at  from candidate_experience
union all select candidate_id, 'skill',                  skill_name,                                                  created_at  from candidate_skills
union all select candidate_id, 'project',                project_name,                                                updated_at  from candidate_projects
union all select candidate_id, 'certification',          certification_name,                                          updated_at  from candidate_certifications
union all select candidate_id, 'resume',                 original_file_name,                                          uploaded_at from candidate_resumes;

create or replace function candidate_stats()
returns jsonb
language sql
stable
as $$
  select jsonb_build_object(
    'total',        (select count(*) from candidates),
    'active',       (select count(*) from candidates where status = 'active'),
    'with_resume',  (select count(distinct candidate_id) from candidate_resumes),
    'recent_30d',   (select count(*) from candidates where created_at >= now() - interval '30 days')
  );
$$;


-- -----------------------------------------------------------------------------
-- 7. ROW LEVEL SECURITY
--    Candidates: only their own rows. HR (is_hr()): everything.
--    The Next.js HR area uses service_role (bypasses RLS) until HR sign-in exists.
-- -----------------------------------------------------------------------------
drop policy if exists "candidate read own" on candidates;
create policy "candidate read own" on candidates
  for select to authenticated using (user_id = auth.uid());

drop policy if exists "candidate update own" on candidates;
create policy "candidate update own" on candidates
  for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());

drop policy if exists "hr manage candidates" on candidates;
create policy "hr manage candidates" on candidates
  for all to authenticated using (is_hr()) with check (is_hr());

do $$
declare t text;
begin
  foreach t in array array['candidate_education', 'candidate_experience', 'candidate_skills',
                           'candidate_projects', 'candidate_certifications', 'candidate_resumes'] loop
    execute format('alter table %I enable row level security', t);
    execute format('drop policy if exists "owner manage" on %I', t);
    execute format('create policy "owner manage" on %I for all to authenticated
                      using (candidate_id = current_candidate_id())
                      with check (candidate_id = current_candidate_id())', t);
    execute format('drop policy if exists "hr manage" on %I', t);
    execute format('create policy "hr manage" on %I for all to authenticated
                      using (is_hr()) with check (is_hr())', t);
    execute format('revoke all on %I from anon', t);
    execute format('grant select, insert, update, delete on %I to authenticated', t);
    execute format('grant all on %I to service_role', t);
  end loop;
end $$;

-- Resume metadata is immutable for candidates except the primary flag.
revoke update on candidate_resumes from authenticated;
grant update (is_primary) on candidate_resumes to authenticated;

-- Candidates: select/update own row (policies above). Insert/delete: HR only via RLS.
grant select, insert, update, delete on candidates to authenticated;
revoke all on candidates from anon;

grant select on candidate_profile_activity to authenticated;
revoke all on candidate_profile_activity from anon;
revoke all on candidates_overview from anon, authenticated;
grant select on candidates_overview, candidate_profile_activity to service_role;

revoke execute on function candidate_stats() from public, anon, authenticated;
grant execute on function candidate_stats() to service_role;
revoke execute on function claim_candidate_profile() from public, anon;
grant execute on function claim_candidate_profile() to authenticated, service_role;
revoke execute on function current_candidate_id() from public, anon;
grant execute on function current_candidate_id() to authenticated, service_role;
revoke execute on function set_primary_resume(uuid) from public, anon;
grant execute on function set_primary_resume(uuid) to authenticated, service_role;


-- -----------------------------------------------------------------------------
-- 8. STORAGE — private buckets; objects live under <candidate_id>/...
-- -----------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values
  ('candidate-resumes', 'candidate-resumes', false, 5242880,
   array['application/pdf', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document']),
  ('candidate-avatars', 'candidate-avatars', false, 2097152,
   array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update set
  public = false,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "candidate files: read own or hr" on storage.objects;
create policy "candidate files: read own or hr" on storage.objects
  for select to authenticated
  using (bucket_id in ('candidate-resumes', 'candidate-avatars')
         and ((storage.foldername(name))[1] = public.current_candidate_id()::text or public.is_hr()));

drop policy if exists "candidate files: upload own or hr" on storage.objects;
create policy "candidate files: upload own or hr" on storage.objects
  for insert to authenticated
  with check (bucket_id in ('candidate-resumes', 'candidate-avatars')
              and ((storage.foldername(name))[1] = public.current_candidate_id()::text or public.is_hr()));

drop policy if exists "candidate files: delete own or hr" on storage.objects;
create policy "candidate files: delete own or hr" on storage.objects
  for delete to authenticated
  using (bucket_id in ('candidate-resumes', 'candidate-avatars')
         and ((storage.foldername(name))[1] = public.current_candidate_id()::text or public.is_hr()));

commit;
