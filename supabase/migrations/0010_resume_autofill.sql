-- =============================================================================
-- HireWise — Resume upload & profile auto-fill
--
-- Run after 0001–0009 (Supabase → SQL editor → paste → Run). Safe to re-run.
-- Only ADDS nullable columns; no existing value, policy or grant changes.
--
--   1. candidates: linkedin_url, github_url, portfolio_url (profile links had
--      no column, so neither the AI nor the candidate could save them).
--   2. candidate_certifications: expiry_date, credential_id.
--   3. apply_parsed_profile(): same signature and grants; additionally writes
--      the new columns when the reviewed data contains them. Behaviour for
--      every existing field is unchanged.
-- Existing RLS covers the new columns (candidates edit only their own rows).
-- =============================================================================

begin;

alter table candidates
  add column if not exists linkedin_url  text check (linkedin_url  is null or (linkedin_url  ~* '^https?://' and length(linkedin_url)  <= 500)),
  add column if not exists github_url    text check (github_url    is null or (github_url    ~* '^https?://' and length(github_url)    <= 500)),
  add column if not exists portfolio_url text check (portfolio_url is null or (portfolio_url ~* '^https?://' and length(portfolio_url) <= 500));

alter table candidate_certifications
  add column if not exists expiry_date   date,
  add column if not exists credential_id text check (credential_id is null or length(btrim(credential_id)) between 1 and 120);

do $$ begin
  alter table candidate_certifications
    add constraint chk_certification_expiry check (expiry_date is null or issue_date is null or expiry_date >= issue_date);
exception when duplicate_object then null; end $$;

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
  v_p          jsonb := p_rows -> 'personal';
begin
  select * into v_parsing from resume_parsing_results where parsing_id = p_parsing_id for update;
  if not found then
    raise exception 'Parsing result not found' using errcode = 'HR404';
  end if;
  if v_parsing.status <> 'review_required' then
    raise exception 'This extraction has already been reviewed (status: %)', v_parsing.status using errcode = 'HR409';
  end if;
  v_cid := v_parsing.candidate_id;

  if 'personal' = any (p_sections) and jsonb_typeof(v_p) = 'object' then
    update candidates c set
      full_name             = coalesce(nullif(v_p ->> 'full_name', ''), c.full_name),
      phone                 = case when v_p ? 'phone' then nullif(v_p ->> 'phone', '') else c.phone end,
      location              = coalesce(v_p ->> 'location', c.location),
      professional_headline = coalesce(v_p ->> 'professional_headline', c.professional_headline),
      linkedin_url          = case when v_p ? 'linkedin_url'  then nullif(v_p ->> 'linkedin_url', '')  else c.linkedin_url end,
      github_url            = case when v_p ? 'github_url'    then nullif(v_p ->> 'github_url', '')    else c.github_url end,
      portfolio_url         = case when v_p ? 'portfolio_url' then nullif(v_p ->> 'portfolio_url', '') else c.portfolio_url end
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
    insert into candidate_certifications (candidate_id, certification_name, issuing_organization, issue_date, expiry_date, credential_id, credential_url)
    select v_cid, x.certification_name, x.issuing_organization, x.issue_date, x.expiry_date, nullif(x.credential_id, ''), x.credential_url
    from jsonb_to_recordset(coalesce(p_rows -> 'certifications', '[]'))
      as x(certification_name text, issuing_organization text, issue_date date, expiry_date date, credential_id text, credential_url text)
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

revoke execute on function apply_parsed_profile(uuid, jsonb, jsonb, text[]) from public, anon, authenticated;
grant execute on function apply_parsed_profile(uuid, jsonb, jsonb, text[]) to service_role;

commit;

notify pgrst, 'reload schema';
