<!-- Generated from docs/manual/06-database.md by docs/tools/build-manual.mjs — edit the source chapter. -->

> HireWise Database Reference — extracted from the Complete Project Manual (audit date 19 December 2026). Section numbers match the manual.

# 6. Database Architecture

HireWise uses one Supabase PostgreSQL database. The schema is defined only by the migrations in `supabase/migrations/`, applied in order. The table and column details below come from those files.

**Totals:**

| What | Count |
|---|---|
| Tables in repository migrations 0001–0010 (still in use) | 29 |
| Tables added by migration 0011 | 1 (`interview_feedback_revisions`) |
| Tables dropped by later migrations | 2 (`job_skills_weightage`, `interview_schedules`) |
| Views | 13 |

## 6.1 Entity-relationship diagrams

### Core recruiting

```mermaid
erDiagram
  profiles ||--o| candidates : "user_id (account link)"
  departments ||--o{ jobs : department_id
  profiles ||--o{ jobs : created_by
  candidates ||--o{ candidate_resumes : candidate_id
  candidates ||--o{ candidate_education : candidate_id
  candidates ||--o{ candidate_experience : candidate_id
  candidates ||--o{ candidate_skills : candidate_id
  candidates ||--o{ candidate_projects : candidate_id
  candidates ||--o{ candidate_certifications : candidate_id
  candidates ||--o{ applications : candidate_id
  jobs ||--o{ applications : job_id
  candidate_resumes ||--o{ applications : resume_id
  profiles ||--o{ applications : assigned_to
  applications ||--o{ application_status_history : application_id
  applications ||--o{ application_notes : application_id
  applications ||--o{ application_rejections : application_id
```

### AI processing

```mermaid
erDiagram
  candidates ||--o{ resume_parsing_results : candidate_id
  candidate_resumes ||--o{ resume_parsing_results : resume_id
  resume_parsing_results ||--o| resume_parsing_reviews : parsing_id
  candidates ||--o{ resume_screenings : candidate_id
  jobs ||--o{ resume_screenings : job_id
  candidate_resumes ||--o{ resume_screenings : resume_id
  resume_parsing_results ||--o{ resume_screenings : parsing_id
  resume_screenings ||--o{ applications : "screening_id (latest)"
```

### Interviews

```mermaid
erDiagram
  applications ||--o{ interviews : application_id
  interviews ||--o{ interview_assignments : interview_id
  interviewers ||--o{ interview_assignments : interviewer_id
  profiles ||--o| interviewers : "profile_id (login)"
  interviews ||--o{ interview_feedback : interview_id
  interviewers ||--o{ interview_feedback : interviewer_id
  interview_feedback ||--o{ interview_feedback_revisions : "feedback_id (0011)"
  interviews ||--o{ interview_history : interview_id
  interviews ||--o{ interview_decisions : interview_id
  interviews ||--o{ interview_events : interview_id
```

### Notifications and administration

```mermaid
erDiagram
  applications ||--o{ email_outbox : related_application_id
  interviews ||--o{ email_outbox : related_interview_id
  candidates ||--o{ email_outbox : related_candidate_id
  email_outbox ||--o{ email_logs : outbox_id
  profiles ||--o{ audit_logs : actor_id
  profiles ||--o| app_settings : updated_by
```

## 6.2 Table reference

**Conventions used in the table cards:**

- **Primary keys:** `uuid … default gen_random_uuid()`, unless the card says otherwise.
- **Timestamps:** `created_at`/`updated_at` are `timestamptz not null default now()`. Where `updated_at` exists, trigger `trg_set_updated_at` maintains it.
- **Nullable:** a column is nullable only where the card says so.
- **RLS key:**
  - *HR* = `is_hr()`, which is true for `hr`/`admin`.
  - *owner* = `candidate_id = current_candidate_id()`.
  - *service* = the server's service-role key. It bypasses RLS and does all privileged writes.

### Accounts and settings

#### `profiles` (0002)

- **Purpose:** one row per Supabase Auth user; holds the **role**.
- **PK:** `id` (= `auth.users.id`, cascade delete).
- **Columns:**

  | Column | Type and rules | Notes |
  |---|---|---|
  | `full_name` | text, default `''`, ≤ 120 | |
  | `email` | unique, lowercase | |
  | `role` | `user_role`, default `candidate` | indexed |

- **Written by:** trigger `handle_new_user` on `auth.users`.
- **RLS:**
  - Select: own row, or any row for HR.
  - Update: own row, but only the `full_name` column is granted. Users cannot change their own role.
- **Used by:** `lib/hr-auth.ts`, `lib/users.ts`, proxy, every actor check.

#### `app_settings` (0009)

- **Purpose:** single-row system settings.
- **PK:** `id boolean default true check (id)`, so only one row can exist.
- **Columns:**

  | Column | Type and rules |
  |---|---|
  | `organization_name` | default `'HireWise'`, 1–120 |
  | `contact_email` | nullable, valid e-mail |
  | `default_min_passing_score` | int, default 70, 0–100 |
  | `updated_by` | → `profiles`, nullable |

- **RLS:** HR read. Writes by service only.
- **Used by:** `lib/settings.ts`, job form default, reports.

#### `audit_logs` (0009)

- **Purpose:** append-only log of administrative actions.
- **PK:** bigint identity.
- **Columns:**

  | Column | Type and rules |
  |---|---|
  | `actor_id` | → `profiles`, set null on delete |
  | `actor_name` | snapshot |
  | `category` | `jobs`, `users`, `settings` or `reports` |
  | `action` | e.g. `job_created`, `hr_access_granted` |
  | `entity_type` | |
  | `entity_id` | |
  | `metadata` | jsonb, ≤ 4 KB |

- **Indexes:** `created_at desc`, `(entity_type, entity_id)`.
- **Immutable:** trigger forbids update and delete.
- **RLS:** HR read. Insert by service.
- **Used by:** `lib/audit.ts`, logs page.

### Jobs

#### `departments` (0001)

- **PK:** `department_id serial`.
- **Columns:** `name` (unique, non-empty).
- **Seed values:** Engineering, Data & Analytics, Design, Marketing, Human Resources, Finance.
- **RLS:**
  - Everyone can read.
  - HR can manage (there is no UI for it).

#### `jobs` (0001 as `job_postings`, renamed and extended in 0002)

- **Purpose:** job openings and their screening configuration.
- **PK:** `job_id`.
- **FKs:**
  - `department_id` → `departments` (restrict).
  - `created_by` → `profiles` (set null).
- **Columns:**

  | Column | Type and rules |
  |---|---|
  | `title` | 3–150 |
  | `summary` | 1–500 |
  | `description` | 1–10,000 |
  | `responsibilities`, `required_qualifications`, `preferred_qualifications` | text |
  | `required_skills`, `optional_skills` | `text[]`, validated by `job_skills_valid()` |
  | `minimum_experience` | 0–50 |
  | `maximum_experience` | nullable, ≥ min |
  | `education_requirements` | text |
  | `employment_type` | `Full-time`, `Part-time`, `Contract` or `Internship` |
  | `workplace_type` | `on_site` (default), `remote` or `hybrid` |
  | `location` | default `Remote` |
  | `application_deadline` | date, nullable |
  | `vacancies` | 1–1000, default 1 |
  | `visibility` | `public` (default) or `internal` |
  | `screening_criteria` | text |
  | `min_passing_score` | 0–100, default 70 |
  | `technical_skills_weight` / `experience_weight` / `education_weight` / `projects_weight` | defaults 40/30/15/15; **must total 100** |
  | `status` | `job_status`, default `draft` |
  | `published_at`, `closed_at`, `archived_at` | nullable |

- **Checks:** a non-draft job needs at least 1 required skill.
- **Triggers:**
  - `job_lifecycle`: allowed status moves, deadline check on publish, timestamps.
  - `job_delete_guard`: only drafts can be deleted.
- **Indexes:** status, department, employment type, workplace type, `lower(location)`, `created_at desc`, deadline, `created_by`.
- **RLS:**
  - Anon and authenticated can read rows that are `published` **and** `public`.
  - HR can manage.
- **Used by:** `lib/mutations/jobs.ts`, `lib/queries/jobs.ts`, portal, screening.

### Candidates and resumes

#### `candidates` (0001, extended in 0003 and 0010)

- **Purpose:** candidate profile. It can exist with or without a login.
- **PK:** `candidate_id`.
- **Columns:**

  | Column | Type and rules |
  |---|---|
  | `full_name` | 2–120 |
  | `email` | unique, lowercase, valid |
  | `phone` | nullable, pattern |
  | `user_id` | unique → `profiles`, set null, nullable |
  | `location` | text |
  | `profile_picture_path` | nullable |
  | `professional_headline` | ≤ 160 |
  | `professional_summary` | ≤ 5000 |
  | `career_objective` | ≤ 2000 |
  | `status` | `active` (default) or `inactive` |
  | `linkedin_url`, `github_url`, `portfolio_url` | nullable, https (0010) |

- **Triggers:**
  - `candidate_protect_columns`: a candidate cannot change their own `email`, `user_id` or `status`.
  - `candidate_delete_guard`: a candidate with applications cannot be deleted.
  - touch-candidate: section edits update `updated_at`.
- **Indexes:** `created_at desc`, `lower(full_name)`, status.
- **RLS:**
  - Candidate reads and updates own row.
  - HR can manage.
  - No access for anon.

#### `candidate_education`, `candidate_experience`, `candidate_skills`, `candidate_projects`, `candidate_certifications` (0003)

- **Purpose:** profile sections. Each table has a uuid PK and a `candidate_id` FK (cascade delete).
- **Columns and rules:**

  | Table | Key columns and rules |
  |---|---|
  | `candidate_education` | `level` (`education_level`), `degree`, `institution`, `field_of_study`, `start_date`, `end_date`, `grade`. End date ≥ start date. |
  | `candidate_experience` | `company_name`, `job_title`, `employment_type` (6 values), `start_date` (required), `end_date`, `currently_working`, `description`. Either current with no end date, or ended with an end date ≥ start. |
  | `candidate_skills` | `skill_name` (1–60), `category` (`technical`, `soft`, `tool`, `language` or `other`). Unique on `(candidate_id, lower(skill_name))`. |
  | `candidate_projects` | `project_name`, `description`, `technologies` (≤ 20), `project_url` (http/https). |
  | `candidate_certifications` | `certification_name`, `issuing_organization`, `issue_date`, `credential_url`; 0010 adds `expiry_date` (≥ issue date) and `credential_id`. |

- **Index:** `candidate_id` on each table.
- **RLS:** owner manages, HR manages.

#### `candidate_resumes` (0003)

- **PK:** `resume_id`.
- **FK:** `candidate_id` (cascade).
- **Columns:**

  | Column | Type and rules |
  |---|---|
  | `original_file_name` | 1–255 |
  | `storage_path` | unique; must start with `<candidate_id>/` |
  | `file_type` | PDF or DOCX MIME type |
  | `file_size` | 1 byte – 5 MB |
  | `is_primary` | default false |
  | `uploaded_at` | |

- **Unique:** one primary resume per candidate (partial unique index).
- **Triggers:** first upload becomes primary; deleting the primary promotes the next one.
- **RLS:**
  - Owner and HR can manage.
  - Authenticated users may update **only** `is_primary`.

### AI tables (0004)

#### `resume_parsing_results`

- **PK:** `parsing_id`.
- **FKs:**
  - `candidate_id` (cascade).
  - `resume_id` (set null).
- **Columns:**

  | Column | Type and rules |
  |---|---|
  | `resume_file_name` | |
  | `status` | `parsing_status`, default `pending` |
  | `extracted_data` | jsonb object |
  | `error_code`, `error_message` | |
  | `model_name` | |
  | `prompt_version` | |
  | `attempt_count` | |
  | `started_at`, `completed_at`, `last_attempt_at` | |

- **State check:**
  - `review_required` and `completed` require data.
  - `failed` requires an error message.
- **Unique:** one in-flight parse (`pending`/`processing`) per resume.
- **Indexes:** `(candidate_id, created_at desc)`, `(resume_id, created_at desc)`, status.
- **RLS:** HR manages. Candidates have no direct access; the autofill code reads through the service role after checking ownership.

#### `resume_parsing_reviews`

- **Purpose:** HR's approve or reject of one parse.
- **Unique:** `parsing_id`.
- **Columns:**

  | Column | Type and rules |
  |---|---|
  | `reviewed_by` | → `profiles` |
  | `reviewer_label` | |
  | `review_status` | `approved` or `rejected` |
  | `approved_data` | required if approved |
  | `applied_sections` | |
  | `apply_summary` | |

- **RLS:** HR manages.

#### `resume_screenings`

- **Purpose:** immutable record of one AI screening.
- **PK:** `screening_id`.
- **FKs:**
  - `candidate_id` (cascade).
  - `job_id`, `resume_id`, `parsing_id` (all set null).
  - `requested_by` → `profiles` (0007).
- **Columns:**

  | Column | Type and rules |
  |---|---|
  | `status` | `screening_status` |
  | `overall_match_score` | 0–100 |
  | `technical_skills_score`, `experience_score`, `education_score`, `projects_score` | 0–100 each |
  | `evidence_coverage` | |
  | `matching_skills`, `missing_skills` | jsonb arrays |
  | `analysis` | jsonb |
  | `recommendation` | `match_recommendation` |
  | `recommendation_reason` | |
  | `model_name` | |
  | `screening_version` | |
  | `job_configuration_snapshot` | jsonb, required |
  | `resume_file_name` | |
  | `error_code`, `error_message` | |
  | `completed_at` | |

- **State check:** `completed` requires the score, recommendation and analysis.
- **Unique:** one in-flight screening.
- **Triggers:**
  - `screening_immutable`: a finished screening cannot be changed.
  - `link_screening`: updates `applications.screening_id`.
  - `email_on_screening`: queues the HR e-mail.
- **RLS:** HR manages. Candidates never see screenings.

### Pipeline

#### `applications` (0001, reworked in 0005)

- **PK:** `application_id`.
- **FKs:**
  - `candidate_id` (cascade).
  - `job_id` (restrict).
  - `resume_id` → `candidate_resumes` (restrict).
  - `assigned_to` → `profiles` (set null).
  - `screening_id` → `resume_screenings` (set null).
- **Columns:**

  | Column | Type and rules |
  |---|---|
  | `status` | `application_status`, default `applied` |
  | `applied_at`, `updated_at` | |
  | `ai_overall_score`, `ai_score_breakdown`, `extracted_skills`, `missing_skills`, `ai_summary`, `meets_threshold`, `parsed_at` | legacy n8n AI columns, kept for old data |
  | `resume_path` | legacy, nullable |

- **Unique:** `(candidate_id, job_id)`, so a candidate can apply once per job.
- **Check:** `resume_id` or `resume_path` must be present.
- **Indexes:** job, status, `applied_at desc`, assignee, resume, candidate, `updated_at desc`.
- **Triggers:**
  - `guard_open_job`: inserts only into published jobs before their deadline.
  - `log_status_change`: writes history.
  - `application_no_delete`: applications can never be deleted.
  - `auto_screen_status`: legacy; never changes the status.
- **RLS:**
  - HR read.
  - **No insert, update or delete for any browser role.** All writes go through functions.
- **Used by:** pipeline, dashboard, reports.

#### `application_status_history` (0001, 0005)

- **PK:** `history_id` (bigint identity).
- **Columns:**

  | Column | Type and rules |
  |---|---|
  | `application_id` | |
  | `old_status` | nullable on the first row |
  | `new_status` | |
  | `changed_by` | label |
  | `changed_by_id` | → `profiles` |
  | `note` | |
  | `changed_at` | |

- **Indexes:** application, `changed_at desc`.
- **Immutable.**
- **Trigger:** `email_on_status_change`.
- **RLS:** HR read. Candidates read a reduced version through `my_application_history`.

#### `application_notes` (0005)

- **Columns:**

  | Column | Type and rules |
  |---|---|
  | `application_id` | restrict |
  | `author_id` | |
  | `author_name` | snapshot |
  | `note_content` | 1–5000 |

- **RLS:**
  - HR read.
  - HR insert/update/delete **own** notes only (`author_id = auth.uid()`).

#### `application_rejections` (0005)

- **Columns:**

  | Column | Type and rules |
  |---|---|
  | `application_id` | |
  | `rejected_by` | |
  | `rejected_by_name` | |
  | `rejection_category` | |
  | `rejection_reason` | 10–2000 |
  | `reversed_at`, `reversed_by` | set when the application is reopened |

- **Unique:** one active (not reversed) rejection per application.
- **RLS:** HR read. Written by `change_application_status()`.

### Interviews (0006)

#### `interviewers`

- **PK:** `interviewer_id`.
- **Columns:**

  | Column | Type and rules |
  |---|---|
  | `full_name` | 2–120 |
  | `email` | unique, lowercase, valid |
  | `department_id` | nullable |
  | `profile_id` | unique → `profiles`, nullable; the login link |
  | `designation` | |
  | `is_active` | default true |
  | `created_by` | |
  | `email_notifications` | default true (0007) |
  | `invited_at`, `invited_by`, `invite_count` | (0011) |

- **RLS:**
  - In 0006: HR manages, an interviewer reads their own row.
  - **0011:** browsers may only read (HR, or self); all writes go through the server.

#### `interviewer_availability` (0001)

- **Status:** legacy fixed time slots. **No longer used.** The scheduler checks conflicts against real interviews.
- **RLS:** enabled with no policy, so only the service role can access it.

#### `interviews`

- **PK:** `interview_id`.
- **FK:** `application_id` (restrict).
- **Columns:**

  | Column | Type and rules |
  |---|---|
  | `round_number` | 1–50 |
  | `round_name` | 2–80 |
  | `interview_type` | `interview_mode`, default `online` |
  | `starts_at`, `ends_at` | end after start; at most 12 h |
  | `timezone` | |
  | `meeting_link` | ≤ 500 |
  | `location` | ≤ 300 |
  | `instructions` | ≤ 4000 |
  | `hr_notes` | ≤ 4000; **HR only** |
  | `status` | `interview_status`, default `scheduled` |
  | `cancellation_reason`, `cancelled_at`, `cancelled_by` | |
  | `completed_at`, `completed_by` | |
  | `created_by`, `updated_by` | |

- **Checks:**
  - Cancelled ⇔ `cancelled_at` is set, and a reason is required.
  - Completed ⇒ `completed_at` is set.
- **Unique:** one `scheduled` interview per application and round name.
- **Indexes:** `(application_id, starts_at)`, `starts_at`, `(status, starts_at)`.
- **No delete** (trigger).
- **RLS:** HR read. Interviewers and candidates read through views.

#### `interview_assignments`

- **Columns:**
  - `interview_id` (cascade).
  - `interviewer_id` (restrict).
  - `assigned_by`, `assigned_at`.
- **Unique:** `(interview_id, interviewer_id)`.
- **RLS:** HR read; an interviewer reads their own assignments.

#### `interview_feedback`

- **Columns:**

  | Column | Type and rules |
  |---|---|
  | `interview_id`, `interviewer_id` | |
  | `technical_knowledge_rating`, `communication_rating`, `problem_solving_rating`, `experience_rating`, `overall_rating` | 1–5 each |
  | `strengths`, `improvement_areas`, `comments` | ≤ 4000 each |
  | `recommendation` | `interview_recommendation` |
  | `submitted_at`, `updated_at` | |

- **Unique:** `(interview_id, interviewer_id)`.
- **No delete.**
- **RLS:** HR read; an interviewer reads their own feedback.
- **Written by:** `submit_interview_feedback()`.

#### `interview_feedback_revisions` (0011)

- **Purpose:** every submitted version of a feedback, append-only.
- **Columns:** the ratings, the text fields, `revision_number`, `recorded_by`, `recorded_at`, `backfilled`.
- **Unique:** `(feedback_id, revision_number)`.
- **RLS:** HR read; the interviewer reads their own.

#### `interview_history`

- **PK:** bigint identity.
- **Columns:**
  - `action`: `scheduled`, `updated`, `rescheduled`, `cancelled`, `completed`, `feedback_submitted`, `feedback_updated` or `decision_recorded`.
  - `previous_values`, `updated_values` (jsonb).
  - `reason`, `performed_by`, `performed_by_name`.
- **Immutable.**
- **RLS:** HR read.

#### `interview_decisions`

- **Columns:**

  | Column | Type and rules |
  |---|---|
  | `application_id` | |
  | `interview_id` | |
  | `decision` | |
  | `decision_reason` | |
  | `previous_status`, `new_status` | |
  | `decided_by`, `decided_by_name`, `decided_at` | |

- **Immutable.**
- **RLS:** HR read.

#### `interview_events`

- **Purpose:** internal event log for notifications.
- **PK:** bigint identity.
- **Columns:**
  - `event_type`: `interview_scheduled`, `interview_rescheduled`, `interview_cancelled`, `interview_completed` or `interview_decision_updated`.
  - `payload`, `processed_at`, `processing_error`.
- **Index:** partial index on unprocessed events.
- **Trigger:** `email_on_interview_event`. Only *scheduled* and *rescheduled* events produce e-mails.
- **RLS:** no browser access.

### Notifications (0007, 0008)

#### `email_outbox`

- **Purpose:** one row per e-mail to send (the outbox pattern).
- **PK:** `id`.
- **Unique:** `event_id`, `dedupe_key` (≤ 300). The dedupe key is what stops the same e-mail being queued twice.
- **Columns:**

  | Column | Type and rules |
  |---|---|
  | `event_type` | `email_event_type`, 8 values |
  | `recipient_email` | valid |
  | `recipient_name` | |
  | `recipient_role` | `candidate`, `hr` or `interviewer` |
  | `related_candidate_id`, `related_application_id`, `related_interview_id`, `related_screening_id`, `related_parsing_id` | all set null on delete |
  | `payload` | jsonb |
  | `status` | `email_status`: `pending`, `processing`, `sent`, `failed`, `retry_scheduled` or `skipped` |
  | `retry_count` | |
  | `max_attempts` | default 5 |
  | `next_attempt_at` | |
  | `attempt_token`, `lease_expires_at` | |
  | `subject`, `template_name`, `provider`, `provider_message_id` | |
  | `last_error` | ≤ 2000 |
  | `sent_at` | |
  | `sync_records`, `sheets_status`, `sheets_error`, `sheets_synced_at` | (0008) |

- **Indexes:** due rows, processing leases, `(status, created_at)`, `created_at`, application, interview, failed Sheets syncs.
- **RLS:** enabled; **service only**.

#### `email_logs`

- **Purpose:** one immutable row per delivery attempt.
- **Columns:**
  - `outbox_id` (cascade), `event_id`, `attempt`.
  - `recipient_email`, `subject`, `template_name`.
  - `delivery_status`: `sent`, `failed_temporary`, `failed_permanent`, `dispatch_failed`, `outcome_unknown` or `skipped`.
  - `provider_message_id`, `error_message`, `sent_at`.
  - `sheets_status`, `sheets_error` (0008).
- **RLS:** service only.

## 6.3 Views

| View | Who can read | Purpose |
|---|---|---|
| `applications_full_view` | service | Application + candidate + job + score, used by dashboard lists |
| `candidates_anonymized_view` | service | Candidate data without identity fields (legacy) |
| `jobs_overview` | service | Jobs with application counts |
| `candidates_overview` | service | Candidate list with completion and resume info |
| `candidate_profile_activity` | authenticated + service | Profile activity timestamps |
| `pipeline_applications` | service | Application cards for the pipeline, applicants, decisions and analytics |
| `my_applications` | authenticated (self-filtered) | The candidate's applications. No notes, no AI scores. |
| `my_application_history` | authenticated (self-filtered) | The candidate's stage history. No notes or actors. |
| `interviews_overview` | service | Interviews with candidate, job, panel names and feedback count |
| `interviewers_overview` | service | Interviewer directory with load and invite state |
| `my_assigned_interviews` | authenticated (self-filtered via `current_interviewer_id()`) | The interviewer's assignments. **No HR notes.** |
| `my_interviews` | authenticated (self-filtered) | The candidate's interviews. Meeting link only while scheduled; no HR notes; no interviewer names. |
| `hr_activity_log` | service | Unified HR activity feed |

## 6.4 Key database functions

| Function | Called by | What it does |
|---|---|---|
| `is_hr()`, `current_candidate_id()`, `current_interviewer_id()` | RLS policies | Role and identity helpers (SECURITY DEFINER) |
| `handle_new_user()` | trigger on `auth.users` | Creates the profile with role `candidate` |
| `claim_candidate_profile()` | `lib/auth.ts` | Links or creates the candidate record for the session |
| `claim_interviewer_account()` | `lib/interviews/interviewer.ts` | Links the session to the interviewer record with the same confirmed e-mail; sets role `interviewer` |
| `link_interviewer_account()` (0011) | invite API | The single write path tying a login to an interviewer |
| `set_primary_resume()` | resume API | Switches the primary resume |
| `apply_parsed_profile()`, `reject_parsed_profile()` | parsing review, autofill | Copies approved AI data into the profile (duplicate-safe), or records a rejection |
| `submit_application()` | `/api/me/applications` | The candidate applies |
| `change_application_status()`, `assign_application()` | pipeline APIs | Status changes with rules; assignee |
| `schedule_interview()`, `update_interview()`, `cancel_interview()`, `complete_interview()`, `record_interview_decision()`, `interview_conflicts()` | interview APIs | Interview lifecycle |
| `submit_interview_feedback()` | interviewer API | Feedback with assignment and lock rules |
| `hr_dashboard_summary()`, `interview_dashboard_summary()`, `candidate_stats()`, `ai_screening_summary()`, `email_outbox_summary()` | dashboards | Counters |
| `email_enqueue()`, `email_claim_due()`, `email_record_delivery()`, `email_record_sheets()`, `email_dispatch_failed()`, `email_retry()`, `email_backoff()` | notification service | Outbox processing |

Custom error codes raised by the functions are mapped to HTTP in `lib/api.ts`:

| Error code | HTTP |
|---|---|
| `HR401` | 401 |
| `HR403` | 403 |
| `HR404` | 404 |
| `HR409` | 409 |
| `HR422` | 422 |
| `23505` (unique violation) | 409 |
| `23514` (check violation) | 422 |
| `42501` (permission denied) | 500, with a migration hint |

## 6.5 Data flow of the main operations (verified against the code)

**Resume upload → evidence → screening.** Each arrow says whether the step is **automatic** or **manual**.

```mermaid
flowchart TB
  U[Upload: POST /api/me/resumes] -->|automatic| S[(Storage: candidate-resumes)]
  U -->|automatic| R[(candidate_resumes)]
  R -->|MANUAL: HR Parse with AI<br/>or candidate autofill| P[(resume_parsing_results<br/>review_required)]
  P -->|MANUAL: HR approves sections| PR[(resume_parsing_reviews<br/>+ profile tables)]
  P -->|MANUAL: HR Run screening| SC[(resume_screenings)]
  PR -.->|approved data preferred| SC
  SC -->|automatic trigger| A[(applications.screening_id)]
  SC -->|automatic trigger| E[(email_outbox: HR e-mail)]
  A -->|MANUAL: HR moves stage| H[(application_status_history)]
```

So the chain *upload → parse → evaluate → pipeline update* is **not automatic**. Only storing the file and linking a finished screening to its application happen by themselves. Parsing, approval, screening and every stage change are manual HR actions.

**Applying for a job** (all inside one database transaction, apart from the final dispatch):

1. `submit_application()` inserts the `applications` row.
2. Trigger `log_status_change` writes the history row.
3. Trigger `email_on_status_change` writes the `email_outbox` row.
4. After the HTTP response, `queueEmailDispatch()` sends the outbox row to n8n.

**Scheduling an interview** (also one transaction, apart from the dispatch):

1. `schedule_interview()` inserts `interviews`, `interview_assignments` and `interview_history`.
2. It moves the application to `interview_scheduled`, which writes a history row.
3. It inserts an `interview_events` row.
4. Trigger `email_on_interview_event` queues one outbox row for the candidate and one for each eligible interviewer.
5. The dispatcher sends them.
