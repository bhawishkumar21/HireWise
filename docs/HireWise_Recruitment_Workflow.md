<!-- Generated from docs/manual/04-pipeline.md by docs/tools/build-manual.mjs — edit the source chapter. -->

> HireWise Recruitment Workflow — extracted from the Complete Project Manual (audit date 19 December 2026). Section numbers match the manual.

# 4. The Recruitment Pipeline, Step by Step

## 4.1 Statuses

### Application status (`application_status` enum, migration 0005)

These are the **only** stages an application can be in. Their order comes from `APPLICATION_STATUS_ORDER` in `lib/labels.ts`.

| # | DB value | Meaning | Set by |
|---|---|---|---|
| 1 | `applied` | Application received | `submit_application()`, when the candidate applies |
| 2 | `screening` | HR is screening the application | **HR manually** (pipeline board) |
| 3 | `under_review` | Under HR review | **HR manually** |
| 4 | `shortlisted` | Approved for interviews | **HR manually**, or automatically when the last scheduled interview is cancelled and none has been completed |
| 5 | `interview_scheduled` | At least one interview is booked | Automatically by `schedule_interview()`. HR can also set it manually (see warning in 4.4) |
| 6 | `interview_completed` | Interviews done, decision pending | Automatically when the last scheduled interview is completed or cancelled and at least one is completed. HR can also set it manually |
| 7 | `selected` | Final decision: hired / selected | HR, through an interview decision or a manual move |
| 8 | `rejected` | Final decision: rejected (category and reason required) | HR, at any stage |

`selected` and `rejected` are **closing** statuses. Leaving them requires an explicit *override* and a note of at least 5 characters (`change_application_status()`, `HR409`/`HR422`).

> **AI never changes the status.** The trigger `trg_auto_screen_status` (0005) only records `meets_threshold` for the legacy score column. The comment in the code reads *"status unchanged: HR decides"*.

### Other status sets used in the pipeline

| Object | Enum / values | Source |
|---|---|---|
| Job | `draft`, `published`, `closed`, `archived` | `job_status` (0002) |
| Interview | `scheduled`, `completed`, `cancelled` | `interview_status` (0001) |
| Interview type | `online`, `onsite` in the UI; `phone` still exists in the enum but the scheduler no longer offers it | `interview_mode` |
| Resume parsing | `pending`, `processing`, `review_required`, `completed`, `failed` | `parsing_status` (0004) |
| Parsing review | `approved`, `rejected` | `parsing_review_status` |
| AI screening | `pending`, `processing`, `completed`, `failed` | `screening_status` |
| AI recommendation | `strong_match`, `potential_match`, `low_match` | `match_recommendation` |
| Interviewer recommendation | `strongly_recommended`, `recommended`, `neutral`, `not_recommended` | `interview_recommendation` (0006) |
| Interview decision | `next_round`, `selected`, `rejected`, `on_hold` | `interview_decision` (0006) |
| Rejection category | `skills_mismatch`, `insufficient_experience`, `education_not_met`, `requirements_mismatch`, `other` | `rejection_category` (0005) |

## 4.2 Lifecycle diagram

```mermaid
flowchart TD
  J0([HR creates job: draft]) --> J1([HR publishes job: published])
  J1 --> R0[Candidate signs up,<br/>builds profile, uploads resume]
  R0 --> A1["applied<br/>e-mail: application_submitted"]
  A1 -.->|optional, manual| P1[HR: Parse with AI<br/>and approve extraction]
  P1 -.-> S1[HR: Run AI screening<br/>advisory score; e-mail to HR]
  A1 --> A2["screening / under_review<br/>(HR, optional, no e-mail)"]
  A1 --> A4
  A2 --> A4["shortlisted<br/>e-mail: application_shortlisted"]
  A4 --> I1["interview_scheduled<br/>HR schedules: e-mail to candidate<br/>and each interviewer"]
  I1 -->|reschedule: e-mail again| I1
  I1 -->|last interview cancelled,<br/>none completed: no e-mail| A4
  I1 -->|HR marks completed| I2[interview_completed]
  I2 --> F1[Interviewers submit feedback]
  F1 --> D1{HR decision}
  D1 -->|next_round / on_hold| I1
  D1 -->|selected| SEL["selected<br/>e-mail: candidate_selected"]
  D1 -->|rejected| REJ
  ANY[["Any open stage<br/>(applied … interview_completed)"]] -->|HR rejects: category + reason| REJ["rejected<br/>e-mail: application_rejected"]
  SEL -.->|reopen: override + note| A2
  REJ -.->|reopen: override + note| A2
  SEL --> X([Offer / onboarding: NOT IMPLEMENTED])
```

## 4.3 Stage-by-stage detail

Each stage answers the ten questions from the brief.

### Stage 1 — Job creation and publishing

| Question | Answer |
|---|---|
| Trigger | HR decides to open a position. |
| Who | HR (`hr`/`admin`). |
| Page / button | **Jobs → Create job** (`/hr/jobs/new`). The button at the bottom reads **Save draft** or **Publish job**, depending on the status chosen. |
| Data entered | Title, department, summary, description, responsibilities, required/preferred qualifications, **required skills (at least 1 to publish)**, optional skills, min/max experience, education requirements, employment type, workplace type, location, deadline, vacancies, visibility (`public`/`internal`), extra screening criteria, **minimum passing score** (defaults from System Settings), **four screening weights that must total 100** (technical, experience, education, projects). |
| API | `POST /api/jobs` (create). `PATCH /api/jobs/:id` (edit). `POST /api/jobs/:id/status {action}` with `publish`, `unpublish`, `close`, `archive` or `restore`. `DELETE /api/jobs/:id` (drafts only). |
| Tables | `jobs` (and `departments` for the dropdown), `audit_logs` (`job_created`, etc.). |
| AI | None. |
| Status | `draft` or `published`. Allowed moves are enforced by trigger `trg_job_lifecycle`: draft → published/archived; published → draft (only with no applications)/closed/archived; closed → published/archived; archived → draft. |
| Next | Published + `public` jobs appear at `/portal/jobs`. `internal` jobs are hidden from the portal and **cannot be applied to** (`submit_application` requires `visibility = 'public'`). |
| On failure | 422 field errors (for example weights ≠ 100, deadline in the past, no required skill). 409 for disallowed moves ("This job already has applications — close it instead of unpublishing", "Only draft jobs can be deleted — archive this job instead"). |

### Stage 2 — Candidate account, profile and resume upload

| Question | Answer |
|---|---|
| Trigger | A candidate wants to apply. HR can also create a profile manually. |
| Who | Candidate (portal), or HR (`/hr/candidates/new`, then upload on the candidate page). |
| Page / button | `/portal/sign-up`, then **My Profile** and **My Resume → Upload**. |
| Data | Profile fields and sections; resume file (**PDF or DOCX, max 5 MB**); optional avatar (JPG/PNG/WebP, max 2 MB). |
| API | `POST /api/me/resumes` (multipart `file`, `primary`), `PATCH/DELETE /api/me/resumes/:id`, `POST /api/me/resumes/:id` (replace). HR equivalents live under `/api/candidates/:id/...`. |
| Tables / storage | `candidate_resumes` (metadata). File stored in bucket **`candidate-resumes`** at `<candidate_id>/<file>`. The extension, MIME type, size and **file signature (magic bytes)** are all checked (`lib/candidates/storage.ts`). The first resume becomes primary automatically (trigger `resume_primary_insert`), and deleting the primary promotes the next one. |
| AI | None automatically. Optional **autofill** (stage 2b). |
| Status | No application status yet. |
| Next | Apply (stage 3). |
| On failure | 422 "Resumes must be 5 MB or smaller" / wrong type / file content does not match its extension. 409 if the profile cannot be claimed (for example an unconfirmed e-mail matching an HR-created profile). |

**Stage 2b — Candidate AI autofill (optional, candidate-initiated).** **My Resume → Fill my profile from my resume** calls `POST /api/me/autofill {resume_id}`. It runs the same Gemini parse as HR (limit **6 AI runs per 24 hours** per candidate). The candidate reviews each field and applies the ones they choose with `POST /api/me/autofill/:parsingId`, which calls `apply_parsed_profile()`. Nothing is applied without the candidate confirming.

### Stage 3 — Application submission

| Question | Answer |
|---|---|
| Trigger | Candidate clicks **Apply** on a job. |
| Who | Signed-in candidate only. HR **cannot** submit an application on someone's behalf. |
| Page | `/portal/jobs/[jobId]` → apply flow (choose one of your resumes). |
| Data | `job_id`, `resume_id`. |
| API | `POST /api/me/applications`. |
| Function | `submit_application()` (SECURITY DEFINER) checks that: the caller has a candidate profile; the job is `published`, `public` and before its deadline; the resume belongs to the caller; the caller has not applied to this job before. |
| Tables | `applications` (status `applied`), `application_status_history` (first row, `changed_by = 'candidate'`, written by trigger `log_status_change`), `email_outbox` (trigger `email_on_status_change` → `application_submitted`). |
| AI | None. |
| Status | **`applied`** |
| Next | The confirmation e-mail is dispatched after the response (`queueEmailDispatch`). HR sees the application under Candidates, Pipeline and Job detail. |
| On failure | 401 not signed in; 422 "This job is not accepting applications"; 403 "Choose one of your own resumes"; 409 "You have already applied for this job" (also enforced by unique key `(candidate_id, job_id)`). |

### Stage 4 — Resume parsing (AI information extraction)

| Question | Answer |
|---|---|
| Trigger | HR wants structured data from a resume. **Manual.** |
| Who | HR. |
| Page / button | Candidate profile (`/hr/candidates/[id]`) → resume card → **Parse with AI** (or **Re-parse**). |
| API | `POST /api/ai/parse {resume_id, force?}`; then `GET /api/ai/parsing/:id`; review with `POST /api/ai/parsing/:id/review` and either `{decision:"reject"}` or `{decision:"approve", data, sections[]}`. |
| Tables | `resume_parsing_results` (`processing` → `review_required` or `failed`). On approval: `resume_parsing_reviews`, the candidate profile tables (through `apply_parsed_profile()`), and the parsing row → `completed`. `email_outbox` (`resume_processed`). |
| AI | **Yes.** Gemini extracts personal info, summary, skills, education, experience, projects, certifications, links and achievements. The output is validated with Zod and sanitised. |
| Status | Parsing status as listed. **The application status does not change.** |
| Next | HR reviews the extraction and approves the sections to apply, or rejects it. Approved data becomes the preferred evidence for screening. |
| On failure | `failed`, with `error_code` (`not_configured`, `rate_limited`, `timeout`, `unavailable`, `invalid_request`, `blocked`, `malformed_response`, `invalid_file`, `unknown`) and a safe message. Retrying reuses the same row (`attempt_count` + 1). Only `invalid_file` failures e-mail the candidate; AI outages are for HR to re-run. 409 if a parse is already running or finished (use **Re-parse**). |

### Stage 5 — AI screening (scoring and matching)

| Question | Answer |
|---|---|
| Trigger | HR wants a match score for a candidate against a job. **Manual.** |
| Who | HR. |
| Page / button | Application page (`/hr/applications/[id]`) → **Run AI screening**. Or the job detail screening panel / candidate page → choose job → **Run screening**. |
| API | `POST /api/pipeline/applications/:id/screen` uses the resume submitted with that application. `POST /api/ai/screenings {candidate_id, job_id}` uses the primary resume. |
| Prerequisites | The job's weights must be valid (whole numbers totalling 100). The resume must have a parse in `review_required` or `completed` status, and that parse must **not** have been rejected in review. |
| Tables | `resume_screenings` (new **immutable** record each run, holding the job configuration snapshot). Trigger `link_screening` sets `applications.screening_id` to the newest completed screening. `email_outbox` (`screening_completed` to the HR user who ran it). |
| AI | **Yes, evidence only.** Gemini classifies each job skill as present/related/absent and judges experience relevance, the education requirement and project relevance. **The numbers are calculated by `lib/ai/scoring.ts`.** See chapter 8. |
| Status | Screening `completed` or `failed`. **The application status does not change.** |
| Next | HR reads the score, breakdown, matching and missing skills, and the "verification points" to check in the interview. |
| On failure | 503 AI not configured; 422 "hasn't been parsed yet", "was rejected in review", "weights add up to X%", or "not enough information"; 502 AI errors. The screening row is stored as `failed` with an error code. |

### Stage 6 — Recruiter review, shortlisting and rejection

| Question | Answer |
|---|---|
| Trigger | HR has looked at the application, CV and (optionally) the AI screening. |
| Who | HR. |
| Page / button | **Recruitment Pipeline** (`/hr/pipeline`): drag a card to another column, or use the stage selector on the application page. Rejecting, selecting and reopening open a confirmation dialog. |
| Data | Target stage; optional note (≤ 2,000 characters). **Rejection: category + reason (10–2,000 characters).** Reopen: override + note (≥ 5 characters). |
| API | `POST /api/pipeline/applications/:id/status {status, note?, override?, rejection?}`. Notes: `POST /api/pipeline/applications/:id/notes`. Assignee: `PATCH /api/pipeline/applications/:id {assigned_to}`. |
| Function | `change_application_status()`: locks the row, checks the actor is HR, applies the closing/override rules, writes `application_rejections` (or reverses it on reopen), updates the status, and the trigger writes history with the actor's name and id. |
| Tables | `applications`, `application_status_history`, `application_rejections`, `application_notes`, `email_outbox`. |
| AI | None. |
| E-mails | `application_shortlisted` only for a **forward** move into `shortlisted` from `applied`, `screening` or `under_review`. `application_rejected` on reject. Each is sent **at most once per application, ever** (dedupe key `type:application_id`). Moving to `screening` or `under_review` sends nothing. |
| On failure | 409 "already in this stage" / "This application is selected. Reopen it with an override and a note." 422 "A rejection needs a category and an explanation of at least 10 characters". |

### Stage 7 — Interview scheduling and rescheduling

| Question | Answer |
|---|---|
| Trigger | The application is `shortlisted` (or already in the interview stage). |
| Who | HR. |
| Page / button | **Interviews → Schedule interview** (`/hr/interviews/new`), or from the application page. Edit: `/hr/interviews/[id]/edit`. |
| Data | Round name, type (`online` needs a meeting link; `onsite` needs a location), date, start/end time, time zone, instructions (visible to the candidate and interviewers), **HR notes (HR only)**, interviewers (at least 1, maximum 10, all active), "allow conflicts". |
| API | `POST /api/interviews` (schedule). `PATCH /api/interviews/:id` (edit/reschedule; a reason is required when logistics change). `POST /api/interviews/conflicts` (live overlap check). |
| Function | `schedule_interview()`: the application must be `shortlisted`, `interview_scheduled` or `interview_completed`; the start must be in the future and the duration ≤ 12 hours; the same round name cannot be scheduled twice; it checks overlaps for the interviewers and the candidate (blocking unless overridden); inserts `interviews`, `interview_assignments`, `interview_history`; moves the application to `interview_scheduled`; emits `interview_events`. |
| Tables | `interviews`, `interview_assignments`, `interview_history`, `interview_events`, `applications`, `application_status_history`, `email_outbox`. |
| E-mails | `interview_scheduled` to the candidate and to **every assigned interviewer who is active and has notifications on**. On reschedule (time, type, link, location or panel changed): `interview_rescheduled` to the same people. **(0011)** An interviewer newly added to an existing interview gets an "assigned" version of the e-mail. |
| On failure | 422 "Only shortlisted applications… can be scheduled", "must start in the future". 409 duplicate round, or conflicts (unless *allow conflicts* is ticked). |

### Stage 8 — Interview completion, cancellation and feedback

| Question | Answer |
|---|---|
| Trigger | The interview has taken place, or must be cancelled. |
| Who | HR marks complete or cancels. **Interviewers** submit feedback. |
| Page / button | HR: interview page → **Mark as completed** / **Cancel interview**. Interviewer: `/interviewer/interviews/[id]` → feedback form. |
| Data | Cancel: reason (5–2,000). Complete: optional note. Feedback: five 1–5 ratings (technical knowledge, communication, problem solving, experience, overall), strengths, weaknesses (at least 3 characters each), notes (at least 20 characters), recommendation. |
| API | `POST /api/interviews/:id/complete`, `POST /api/interviews/:id/cancel`, `PUT /api/interviewer/interviews/:id/feedback`. |
| Rules | Complete: only `scheduled` interviews, and only after the start time. Cancel: only `scheduled`. When no scheduled interview remains, the application moves automatically: to `interview_completed` if any interview was completed, otherwise back to `shortlisted` (`interview_sync_application`). Feedback: only for assigned interviewers, not for cancelled interviews, not before the start time, locked once the application is `selected`/`rejected`. One feedback per interviewer per interview; later edits need the version timestamp and **(0011)** create a row in `interview_feedback_revisions`. |
| Tables | `interviews`, `interview_history`, `interview_feedback`, `interview_feedback_revisions` (0011), `applications`, `application_status_history`, `interview_events`. |
| E-mails | **None** for completion, cancellation or feedback. A cancelled interview does **not** notify the candidate or interviewers (only scheduled and rescheduled events produce e-mails). |
| On failure | 409 "Only scheduled interviews can be cancelled/marked as completed". 422 "This interview has not started yet". Feedback 404 (not assigned), 409 (cancelled / locked / changed elsewhere), 422 (validation). |

### Stage 9 — Final selection or rejection

| Question | Answer |
|---|---|
| Trigger | Interviews are complete and feedback has been read. |
| Who | HR. |
| Page / button | Interview page → **Decision panel**, or **Hiring Decisions** (`/hr/decisions`). A manual pipeline move to `selected`/`rejected` is also possible. |
| Data | Decision (`next_round`, `selected`, `rejected`, `on_hold`), reason (≤ 2,000; rejection requires a category and ≥ 10 characters). |
| API | `POST /api/interviews/:id/decision {decision, reason?, rejection_category?}`. |
| Function | `record_interview_decision()`: the interview must be `completed`; the application must be `interview_scheduled`/`interview_completed` and not already final; `selected`/`rejected` are refused while another interview of the application is still scheduled. `next_round` and `on_hold` leave the status unchanged and are recorded only. |
| Tables | `interview_decisions` (immutable), `interview_history`, `applications`, `application_status_history`, `application_rejections`, `email_outbox`. |
| E-mails | `candidate_selected` or `application_rejected` (once per application). |
| On failure | 409 "Mark the interview as completed before recording a decision", "already has a final decision", "Complete or cancel the remaining scheduled interviews before making a final decision". |

### Stage 10 — Offer and hiring completion

**NOT IMPLEMENTED.** `selected` is the last stage. HireWise has no offer letters, offer acceptance or decline, salary or contract data, onboarding, or automatic closing of a job when its `vacancies` are filled. The `vacancies` field is stored and displayed but nothing enforces it. Closing the job is a manual HR action (**Close**).

## 4.4 Moving between stages: the exact rules

```mermaid
stateDiagram-v2
  direction TB
  [*] --> applied: candidate applies
  applied --> screening: HR
  applied --> under_review: HR
  screening --> under_review: HR
  applied --> shortlisted: HR
  screening --> shortlisted: HR
  under_review --> shortlisted: HR
  shortlisted --> interview_scheduled: schedule_interview()
  interview_scheduled --> interview_completed: last interview completed
  interview_scheduled --> shortlisted: last interview cancelled
  interview_completed --> interview_scheduled: next round
  interview_completed --> selected: decision
  interview_completed --> rejected: decision
  selected --> [*]
  rejected --> [*]
  note right of rejected
    HR can also reject from any open stage.
    selected / rejected can be reopened
    with an override and a note.
  end note
```

The diagram shows the **intended** flow. The database enforces less than this:

1. **`change_application_status()` lets HR move an application from any non-closing stage to any other stage.** Only these are enforced: "not the same stage", the override rule for closing stages, and the rejection details.
2. **The pipeline board offers every column.** HR can therefore drag an application to `interview_scheduled` or `interview_completed` **without any interview existing**, or straight from `applied` to `selected`.
3. Reopening a closed application can target **any** stage, not only `under_review`. The diagram shows one example.
4. The rejection e-mail is sent only once per application. If an application is rejected, reopened and rejected again, the second rejection sends no e-mail. Likewise, a second "shortlisted" or "selected" sends nothing.

> **Recommendation (not implemented):** restrict manual moves into `interview_scheduled`/`interview_completed` so that only the interview procedures can set them. Until then, operators should move applications into interview stages **only by scheduling an interview**.

## 4.5 Status history and audit trail

- Every status change writes one row to **`application_status_history`**: old status, new status, actor name and id, note, server time. Rows **cannot be updated or deleted** (trigger `history_immutable`).
- Applications themselves **cannot be deleted** (trigger `application_no_delete`). Reject them instead.
- Interviews cannot be deleted. `interview_history`, `interview_decisions`, `email_logs` and `audit_logs` are append-only.
- Candidates see a simplified history (`my_application_history`: stages and dates, no notes, no actor names).
