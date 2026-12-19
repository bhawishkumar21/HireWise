<!-- Generated from docs/manual/07-api.md by docs/tools/build-manual.mjs — edit the source chapter. -->

> HireWise API Reference — extracted from the Complete Project Manual (audit date 19 December 2026). Section numbers match the manual.

# 7. API Reference

All endpoints are Next.js route handlers under `app/api/**/route.ts`, with one more at `app/auth/callback/route.ts`. There are **78 endpoints** (HTTP method + path) in **58 route files**.

## 7.1 Shared conventions

- **Base URL:** the site origin, for example `http://localhost:3000` in development.
- **Authentication:** the Supabase session cookie, sent automatically by the browser. No API keys are used, except for `/api/n8n/dispatch`, which uses a Bearer secret.
- **Content type:** JSON (`application/json`). File uploads use `multipart/form-data` with a `file` field.
- **Successful responses:** JSON with status 200 or 201. File links answer with `302` to a 60-second signed URL.
- **Error responses** always have this shape:

  ```json
  { "error": "Human-readable message", "fieldErrors": { "field": ["message"] } }
  ```

  `fieldErrors` is present only for validation errors.

- **Status codes:**

  | Code | Meaning |
  |---|---|
  | 400 | Invalid JSON |
  | 401 | Signed out |
  | 403 | Wrong role, cross-site request, or database `HR403` |
  | 404 | Not found, or not yours |
  | 409 | Conflict or business rule (`HR409`) |
  | 422 | Validation (`HR422`) |
  | 423 | Account deactivated (sign-in only) |
  | 429 | Rate limit |
  | 500 | Unexpected database error |
  | 502 | AI or upstream failure |
  | 503 | AI or n8n not configured |

- **Guards:**
  - **HR** = `requireHrApi()`, which needs role `hr` or `admin`.
  - **Candidate** = `selfScope()` / `getCandidateSession()`, which takes the candidate id from the session.
  - **Interviewer** = `requireInterviewerApi()`.
  - **SO** = `sameOriginOr403()`, which refuses cross-site requests.
- **Where request bodies are defined:** the Zod schemas in `lib/validation.ts`, `lib/candidates/validation.ts`, `lib/interviews/validation.ts`, `lib/applications/status.ts` and `lib/settings.ts`. The limits below repeat what those schemas enforce.
- **No public, unauthenticated data API exists.** The public job pages read data server-side.

## 7.2 Authentication (`/api/auth/*`, `/auth/callback`)

| Method & path | Purpose | Auth | Body / params | Response | Main errors | Called from |
|---|---|---|---|---|---|---|
| `POST /api/auth/sign-up` | Create a candidate account | none | `{full_name, email, password}` | `{needsConfirmation: boolean}` | 422 weak password or invalid fields; 429 e-mail quota or too many attempts; 400 | `components/portal/auth-forms.tsx` |
| `POST /api/auth/sign-in` | Sign in, set cookies, return role | none | `{email, password}` | `{ok:true, role}` | 401 wrong credentials; 403 unconfirmed; 423 deactivated; 429 | `auth-forms.tsx` |
| `POST /api/auth/sign-out` | Sign out | session | none | `{ok:true}` | none | `components/portal/account-menu.tsx` and the shells |
| `POST /api/auth/session` | Store a session from an implicit e-mail link | none, but same-origin is required | `{access_token, refresh_token}` | `{ok, role}` | 403 cross-site; 401 invalid tokens | `components/portal/auth-confirm.tsx` |
| `POST /api/auth/resend-confirmation` | Resend the confirmation e-mail | none | `{email}` | `{ok:true, message}` (same answer whether or not the account exists) | 429 | `auth-confirm.tsx` |
| `POST /api/auth/oauth/google` | Start Google sign-in | none | `{next?}` | `{url}` | 502 | `components/portal/google-button.tsx` |
| `GET /auth/callback` | Complete e-mail confirmation, invitation or OAuth | none | `?code=` or `?token_hash=&type=`, `?next=`, `?flow=oauth` | 302 to the role's area, or to `/auth/confirm?status=…` | expired, invalid or cancelled links | Supabase redirect |

**Example: sign in**

```http
POST /api/auth/sign-in
Content-Type: application/json

{ "email": "recruiter@example.com", "password": "********" }
```

```json
{ "ok": true, "role": "hr" }
```

## 7.3 Candidate self-service (`/api/me/*`)

Guard on every endpoint: **Candidate**. The candidate id always comes from the session, and data access uses the RLS-bound client.

| Method & path | Purpose | Body / params | Tables | Called from |
|---|---|---|---|---|
| `GET /api/me` | Own full profile | none | `candidates` + sections + resumes | portal profile / resume pages |
| `PATCH /api/me` | Update personal info or summary | `{part:"personal", full_name, phone, location, headline, links…}` or `{part:"summary", professional_summary, career_objective}` | `candidates` | `use-profile-api.ts` |
| `POST /api/me/sections/:section` | Add a section item (`education`, `experience`, `skills`, `projects`, `certifications`) | that section's fields | `candidate_<section>` | profile sections |
| `PATCH /api/me/sections/:section/:itemId` | Edit an item | that section's fields | same | same |
| `DELETE /api/me/sections/:section/:itemId` | Delete an item | none | same | same |
| `POST /api/me/resumes` | Upload a resume | multipart `file` (PDF/DOCX ≤ 5 MB), `primary` (`"true"`) | Storage + `candidate_resumes` | `resume-manager.tsx` |
| `POST /api/me/resumes/:resumeId` | Replace that file | multipart `file` | same | same |
| `PATCH /api/me/resumes/:resumeId` | Make primary | `{primary:true}` | `candidate_resumes` | same |
| `DELETE /api/me/resumes/:resumeId` | Delete a resume | none | Storage + table (blocked by FK if an application uses it) | same |
| `GET /api/me/resumes/:resumeId/file` | Open or download the file | `?download=1` | Storage | same |
| `POST /api/me/avatar` / `DELETE /api/me/avatar` | Profile photo | multipart `file` (JPG/PNG/WebP ≤ 2 MB) | `candidate-avatars`, `candidates.profile_picture_path` | profile header |
| `GET /api/me/applications` | My applications | none | view `my_applications` | portal |
| `POST /api/me/applications` | Apply (SO is not used; the cookie is SameSite) | `{job_id, resume_id}` (uuids) | `submit_application()` | `components/portal/apply-flow.tsx` |
| `POST /api/me/autofill` | AI-read own resume (SO; 6 runs per 24 h) | `{resume_id}` | `resume_parsing_results` | `resume-autofill.tsx` |
| `POST /api/me/autofill/:parsingId` | Apply the chosen extracted fields (SO) | the chosen sections and items | `apply_parsed_profile()` | `autofill-review.tsx` |

**Example: apply**

```http
POST /api/me/applications
Content-Type: application/json

{ "job_id": "7d1c…-uuid", "resume_id": "a42e…-uuid" }
```

- **201** → `{ "application_id": "c9f0…-uuid" }`
- **409** → `{ "error": "You have already applied for this job" }`

## 7.4 HR: candidates (`/api/candidates/*`)

Guard on every endpoint: **HR**. The service-role client is used and the candidate id comes from the URL.

| Method & path | Purpose | Body | Called from |
|---|---|---|---|
| `GET /api/candidates` | List and search candidates | `?q=&status=&page=…` | not called by the UI (pages query server-side) |
| `POST /api/candidates` | Create a candidate profile (no login) | `{full_name, email, phone?, location?, …}` | `create-candidate-form.tsx` |
| `GET /api/candidates/:id` | Full profile | none | profile editor |
| `PATCH /api/candidates/:id` | Edit personal info (HR schema: also e-mail and status) or summary | `{part, …}` | profile editor |
| `DELETE /api/candidates/:id` | Delete a profile. Refused (409) if it has applications. | none | `delete-candidate-button.tsx` |
| `POST`/`PATCH`/`DELETE /api/candidates/:id/sections/...` | Same as `/api/me/sections` | | profile editor |
| `POST /api/candidates/:id/resumes`, `POST`/`PATCH`/`DELETE /api/candidates/:id/resumes/:resumeId`, `GET …/file` | Same as `/api/me/resumes` | | `resume-manager.tsx`, application and interview pages |
| `POST`/`DELETE /api/candidates/:id/avatar` | Avatar | | profile header |

## 7.5 HR: jobs (`/api/jobs/*`)

Guard on every endpoint: **HR**. Writes are audited in `audit_logs`.

| Method & path | Purpose | Body / params | Main errors | Called from |
|---|---|---|---|---|
| `GET /api/jobs` | List jobs | `?q=&status=&department=&type=&location=&sort=&page=` | none | not called by the UI |
| `POST /api/jobs` | Create a job | the full job object with `status: "draft" \| "published"` (see 4.3, stage 1) | 422 field errors (weights must total 100, publish needs a future deadline and ≥ 1 required skill) | `job-form.tsx` |
| `GET /api/jobs/:id` | One job | none | 404 | none |
| `PATCH /api/jobs/:id` | Edit a job | the job fields | 422; 409 | `job-form.tsx` |
| `DELETE /api/jobs/:id` | Delete a draft | none | 409 if it is not a draft or has applications | `job-actions.tsx` |
| `POST /api/jobs/:id/status` | Lifecycle action | `{action: "publish" \| "unpublish" \| "close" \| "archive" \| "restore"}` | 409 disallowed move; 422 publish checks | `job-actions.tsx` |

**Example: create a job**

```json
{
  "title": "Junior Data Analyst", "department_id": 2, "summary": "Analyse product data.",
  "description": "…", "required_skills": ["SQL", "Excel"], "optional_skills": ["Python"],
  "minimum_experience": 0, "maximum_experience": 2, "employment_type": "Full-time",
  "workplace_type": "hybrid", "location": "Karachi", "application_deadline": "2027-01-31",
  "vacancies": 1, "visibility": "public", "min_passing_score": 60,
  "technical_skills_weight": 50, "experience_weight": 20, "education_weight": 15, "projects_weight": 15,
  "status": "draft"
}
```

- **201** → `{ "job_id": "…" }`

## 7.6 HR: AI (`/api/ai/*`)

Guard on every endpoint: **HR**.

| Method & path | Purpose | Body | Response | Main errors | Called from |
|---|---|---|---|---|---|
| `POST /api/ai/parse` | Parse a resume | `{resume_id, force?: false}` | `{parsing_id, status:"review_required"}` | 503 AI off; 409 already running or parsed; 422 invalid file; 502 AI error | `resume-parsing-controls.tsx` |
| `GET /api/ai/parsing/:parsingId` | Parsing detail | none | the parsing row + review | 404 | none (the page queries server-side) |
| `POST /api/ai/parsing/:parsingId/review` | Approve (apply sections) or reject | `{decision:"reject"}` or `{decision:"approve", data:{…}, sections:["personal","skills",…]}` | the apply summary | 409 already reviewed; 422 | `parsing-review.tsx` |
| `GET /api/ai/screenings` | Screening history | filters | rows | none | none |
| `POST /api/ai/screenings` | Run a screening (primary resume) | `{candidate_id, job_id}` | `{screening_id, status}` | 503; 422 (weights, not parsed, extraction rejected, insufficient evidence); 502 | `run-screening.tsx` |
| `GET /api/ai/screenings/:screeningId` | One screening | none | the row | 404 | none |

## 7.7 HR: pipeline (`/api/pipeline/*`)

Guard on every endpoint: **HR**.

| Method & path | Purpose | Body | Called from |
|---|---|---|---|
| `GET /api/pipeline/applications` | Applications list | filters | not called by the UI |
| `GET /api/pipeline/applications/:id` | Application detail | none | none |
| `PATCH /api/pipeline/applications/:id` | Assign to an HR user | `{assigned_to: uuid \| null}` | `application-actions.tsx` |
| `POST /api/pipeline/applications/:id/status` | Change stage | `{status, note?, override?, rejection?: {category, reason}}` | `use-status-change.tsx` (board and dialogs) |
| `POST /api/pipeline/applications/:id/notes` | Add a note | `{content}` (1–5000) | `application-actions.tsx` |
| `PATCH`/`DELETE /api/pipeline/notes/:noteId` | Edit or delete **own** note | `{content}` | same |
| `POST /api/pipeline/applications/:id/screen` | Screen using the application's resume | none | same |

**Example: reject**

```json
{ "status": "rejected", "rejection": { "category": "skills_mismatch", "reason": "SQL experience below the level required." } }
```

- **200** → `{ "application_id": "…", "old_status": "under_review", "status": "rejected" }`

## 7.8 HR: interviews and interviewers

Guard on every endpoint: **HR**. The interviewer endpoints also use **SO**.

| Method & path | Purpose | Body | Called from |
|---|---|---|---|
| `POST /api/interviews` | Schedule an interview | `{application_id, round_name, interview_type:"online"\|"onsite", date:"YYYY-MM-DD", start_time:"HH:MM", end_time, timezone, meeting_link?, location?, instructions?, hr_notes?, interviewer_ids:[uuid…], allow_conflicts?}` | `interview-form.tsx` |
| `PATCH /api/interviews/:id` | Edit or reschedule | the same fields + `reason` (required when logistics change) | `interview-form.tsx` |
| `POST /api/interviews/conflicts` | Check overlaps | `{application_id?, exclude_interview_id?, date, start_time, end_time, timezone, interviewer_ids}` | `interview-form.tsx` |
| `POST /api/interviews/:id/cancel` | Cancel | `{reason}` (5–2000) | `interview-actions.tsx` |
| `POST /api/interviews/:id/complete` | Mark completed | `{note?}` | `interview-actions.tsx` |
| `POST /api/interviews/:id/decision` | Record a decision | `{decision:"next_round"\|"selected"\|"rejected"\|"on_hold", reason?, rejection_category?}` | `decision-panel.tsx` |
| `POST /api/interviewers` | Add an interviewer (audited) | `{full_name, email, designation?, department_id?, is_active?, email_notifications?, send_invite?}` | `interviewer-manager.tsx` |
| `PATCH /api/interviewers/:id` | Edit or (de)activate | the same fields | same |
| `POST /api/interviewers/:id/invite` | Send or resend the Supabase invitation (0011) | none | same |

**Example: schedule** response **201**:

```json
{ "interview_id": "…", "round_number": 1, "conflicts_overridden": 0 }
```

A conflict without `allow_conflicts` returns **409** with the list of conflicts.

## 7.9 Interviewer (`/api/interviewer/*`)

Guard on every endpoint: **Interviewer**.

| Method & path | Purpose | Body | Rules | Called from |
|---|---|---|---|---|
| `PUT /api/interviewer/interviews/:id/feedback` | Submit or edit own feedback (SO) | `{technical_knowledge_rating…overall_rating: 1–5, strengths (≥3), improvement_areas (≥3), comments (≥20), recommendation, expected_updated_at: null \| timestamp}` | Must be assigned; interview started and not cancelled; application not final; `expected_updated_at` must match when editing | `feedback-form.tsx` |
| `GET /api/interviewer/interviews/:id/resume` | Open the candidate's resume for an **assigned** interview | `?download=1` | Assignment is checked through `my_assigned_interviews` before signing the URL | interviewer interview page |
| `POST /api/interviewer/password` | Set or change own password (SO) | `{password, confirm}` | Clears the `needs_password` flag | `set-password-form.tsx` |

## 7.10 HR administration, reports, notifications, n8n

| Method & path | Guard | Purpose | Body / params | Called from |
|---|---|---|---|---|
| `PATCH /api/users/:userId` | HR + SO | Rename a user (audited) | `{full_name}` | `user-actions.tsx` |
| `POST /api/users/:userId/role` | HR + SO | Grant or remove HR access (audited) | `{role:"hr"\|"candidate"}` | same |
| `POST /api/users/:userId/status` | HR + SO | Deactivate or reactivate (audited) | `{active: boolean}` | same |
| `PUT /api/settings` | HR + SO | Save settings (audited) | `{organization_name, contact_email, default_min_passing_score}` | `settings-form.tsx` |
| `GET /api/reports/:report` | HR | Download a report (audited). `report` is one of `summary`, `jobs`, `applications`, `funnel`, `interviews`, `decisions` | `?format=csv\|pdf&period=7d\|30d\|90d\|all&from=&to=&job=&status=` | `/hr/reports/downloads` |
| `POST /api/notifications/:eventId/retry` | HR | Re-queue a failed e-mail | none | `retry-button.tsx` |
| `POST /api/notifications/:eventId/resync` | HR | Re-send the Google Sheets records only | none | `resync-button.tsx` |
| `POST /api/n8n/dispatch` | `Authorization: Bearer <HIREWISE_CALLBACK_SECRET>` (constant-time compare) | Send due e-mails (up to 50) | none | the n8n schedule node, every 5 min |

**Example: n8n dispatch**

```http
POST /api/n8n/dispatch
Authorization: Bearer <HIREWISE_CALLBACK_SECRET>
```

```json
{ "dispatched": 3, "sent": 3, "failed": 0 }
```

| Error | Meaning |
|---|---|
| 401 | Wrong or missing secret |
| 503 | `HIREWISE_CALLBACK_SECRET` is not configured |
