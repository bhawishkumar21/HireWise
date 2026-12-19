# 2. Folder and File Structure

This chapter explains the folders and files that control how the application behaves. Generated or third-party folders (`node_modules/`, `.next/`) are skipped.

## 2.1 Top-level tree

```text
HireWise/
├── app/                      Next.js App Router: pages, layouts, API routes   [frontend + backend]
│   ├── (marketing)/          Public landing page and design-system page       [frontend]
│   ├── api/                  58 route files, 78 HTTP endpoints                 [backend]
│   ├── auth/                 /auth/callback (e-mail and OAuth links), /auth/confirm   [backend + frontend]
│   ├── hr/                   HR workspace pages                                [frontend]
│   ├── interviewer/          Interviewer workspace pages                       [frontend]
│   ├── portal/               Candidate portal pages                            [frontend]
│   ├── hr-sign-in/, interviewer-sign-in/   Role-specific sign-in pages         [frontend]
│   ├── layout.tsx, globals.css, not-found.tsx
├── components/               React components, grouped by feature             [frontend]
├── lib/                      Server and shared logic (queries, mutations, AI, auth)   [backend + utility]
├── supabase/migrations/      0001–0011 SQL migrations: schema, RLS, functions  [database]
├── n8n/                      n8n workflow JSON, generator, Sheets templates    [integration]
├── scripts/                  setup-hr-admin.mjs, render-email-previews.mjs     [utility]
├── public/                   Static assets                                     [frontend]
├── PROJECT_DOCUMENTATION/    Earlier project documentation (15 chapters)       [docs]
├── docs/                     This manual and its build tooling                 [docs]
├── skills/                   Animation and design guidance notes for AI coding assistants (not app code)
├── proxy.ts                  Request gate (Next.js 16 "proxy" = middleware)    [backend]
├── next.config.ts            Next.js config: redirects, Turbopack CSS rule     [configuration]
├── package.json              Scripts and dependencies                          [configuration]
├── .env.example              Template of required environment variables        [configuration]
├── eslint.config.mjs, tsconfig.json                                            [configuration]
└── AGENTS.md, README.md
```

## 2.2 `app/` — pages and API routes

### HR workspace (`app/hr/`)

Every page under `/hr` is protected twice: by `proxy.ts`, and by `requireHrPage()` in each page's data loader.

| Route | File | Purpose |
|---|---|---|
| `/hr/dashboard` | `app/hr/dashboard/page.tsx` | Four headline numbers, a "how hiring works" checklist, upcoming interviews |
| `/hr/jobs`, `/hr/jobs/new`, `/hr/jobs/[jobId]`, `/hr/jobs/[jobId]/edit` | `app/hr/jobs/**` | Job list, create, detail (applicants, AI screening panel), edit |
| `/hr/candidates`, `/hr/candidates/new`, `/hr/candidates/[candidateId]` | `app/hr/candidates/**` | Applicant list, create a candidate profile manually, full candidate profile (resumes, AI parsing, screenings) |
| `/hr/candidates/[id]/parsing/[parsingId]` | | Review an AI resume extraction (approve sections or reject) |
| `/hr/pipeline` | `app/hr/pipeline/page.tsx` | Kanban board and table view of all applications by stage |
| `/hr/applications/[applicationId]` | | One application: status, notes, assignee, AI screening, interviews, history |
| `/hr/screening`, `/hr/screening/[screeningId]` | | History of AI screenings, and one screening's breakdown |
| `/hr/interviews`, `/new`, `/calendar`, `/interviewers`, `/[interviewId]`, `/[interviewId]/edit` | `app/hr/interviews/**` | Interview list and summary counters, scheduling form, calendar, interviewer directory, one interview (feedback, decision) |
| `/hr/decisions` | `app/hr/decisions/page.tsx` | Applications waiting for or holding a final decision |
| `/hr/reports`, `/hr/reports/downloads` | | Analytics charts; CSV/PDF report downloads |
| `/hr/users`, `/hr/users/[userId]` | | User management: rename, grant/remove HR access, deactivate/reactivate |
| `/hr/logs`, `/hr/logs/activity` | | E-mail outbox (status, retry, resync Sheets); HR activity log |
| `/hr/settings` | | Organisation name, contact e-mail, default AI pass score |

### Interviewer workspace (`app/interviewer/`)

| Route | Purpose |
|---|---|
| `/interviewer/interviews` | The signed-in interviewer's assigned interviews (upcoming / past / feedback status) |
| `/interviewer/interviews/[interviewId]` | Interview details, candidate profile and resume (assigned interviews only), feedback form |
| `/interviewer/account` | Set a password (after an invitation) or change it |

### Candidate portal (`app/portal/`)

| Route | Purpose |
|---|---|
| `/portal/sign-in`, `/portal/sign-up` | Candidate authentication (the sign-in page also has the HR/Interviewer/Candidate role switcher) |
| `/portal/dashboard` | Profile completion, applications, upcoming interviews |
| `/portal/profile` | Edit personal info, summary, skills, education, experience, projects, certifications |
| `/portal/resume` | Upload, replace, delete resumes; choose the primary one; AI autofill |
| `/portal/jobs`, `/portal/jobs/[jobId]` | Browse published public jobs, view one, apply |
| `/portal/applications` | My applications with their current stage |
| `/portal/interviews` | My interviews (no HR notes, no interviewer names) |

### API routes (`app/api/`)

All 78 endpoints are documented in chapter 7. Grouped by area:

| Folder | Area |
|---|---|
| `api/auth/*` | sign-up, sign-in, sign-out, session hand-off, resend confirmation, Google OAuth |
| `api/me/*` | Candidate self-service: profile, sections, resumes, avatar, applications, autofill |
| `api/candidates/*` | HR management of candidate profiles |
| `api/jobs/*` | HR job CRUD and lifecycle |
| `api/ai/*` | HR AI parsing, parsing review, screenings |
| `api/pipeline/*` | HR application list, status changes, notes, assignee, screening |
| `api/interviews/*`, `api/interviewers/*` | HR interview scheduling and the interviewer directory |
| `api/interviewer/*` | Interviewer feedback, resume access, password |
| `api/notifications/*`, `api/n8n/dispatch` | E-mail retry/resync (HR); dispatch trigger (n8n) |
| `api/reports/*`, `api/settings`, `api/users/*` | Reports, settings, user management (HR) |

## 2.3 `lib/` — business logic

| Path | Type | What it contains | Used by |
|---|---|---|---|
| `lib/supabase/user.ts`, `admin.ts`, `public.ts` | backend | The three Supabase clients (RLS-bound user client; service-role client; anonymous client) | Everything that touches data |
| `lib/env.ts` | config | Lazy, server-only access to `NEXT_PUBLIC_SUPABASE_*`, `SUPABASE_SERVICE_ROLE_KEY`, `GEMINI_*` | Supabase clients, AI |
| `lib/auth.ts` | backend | `getSessionUser()`, `getCandidateSession()` (calls `claim_candidate_profile`) | Candidate pages and APIs |
| `lib/hr-auth.ts` | backend | `getHrActor()`, `requireHrApi()` (401/403 JSON), `requireHrPage()` (redirect) | Every HR page and API |
| `lib/interviews/interviewer.ts` | backend | `getInterviewerSession()`, `requireInterviewerApi()`/`Page()` (calls `claim_interviewer_account`) | Interviewer pages and APIs |
| `lib/auth-redirect.ts` | shared | Where each role lands after sign-in; safe `next` handling; callback URLs | Sign-in forms, `/auth/callback` |
| `lib/portal.ts` | backend | `requireCandidate()` for portal pages | Portal pages |
| `lib/api.ts`, `lib/request-guard.ts` | backend | JSON error helpers; Postgres error → HTTP mapping (`HR403` → 403, etc.); same-origin check | All API routes |
| `lib/validation.ts`, `lib/candidates/validation.ts`, `lib/interviews/validation.ts`, `lib/applications/status.ts` | shared | Zod schemas for every request body | API routes, forms |
| `lib/mutations/jobs.ts`, `lib/queries/jobs.ts` | backend | Job create/update/delete/lifecycle; job lists | `/api/jobs/*`, HR job pages |
| `lib/candidates/*` | backend | Candidate profile queries, mutations, file storage checks (magic-byte sniffing), shared handlers for `/api/me` and `/api/candidates` | Profile APIs and pages |
| `lib/applications/*` | backend | Pipeline queries, status changes, notes, assignment, candidate portal reads | Pipeline APIs and pages |
| `lib/interviews/*` | backend | Scheduling, rescheduling, cancel/complete/decision, interviewer directory, invitations (`accounts.ts`), time-zone helpers | Interview APIs and pages |
| `lib/ai/gemini.ts` | backend | The only Gemini client: structured JSON, timeout, retries, error mapping | Parser and screening |
| `lib/ai/prompts.ts` | backend | System prompts (parsing, screening), untrusted-content wrapper, prompt versions | Parser and screening |
| `lib/ai/resume-content.ts` | backend | Downloads the stored file; PDF passed to Gemini as-is, DOCX converted to text with mammoth | Parser |
| `lib/ai/resume-parser.ts` | backend | `parseResume()`: claim → Gemini → sanitise → save as `review_required` | `/api/ai/parse`, autofill |
| `lib/ai/resume-screening.ts` | backend | `runScreening()`: job snapshot + approved evidence → Gemini → `scoreScreening()` → immutable record | `/api/ai/screenings`, `/api/pipeline/.../screen` |
| `lib/ai/scoring.ts` | shared | **Deterministic** scoring rules and recommendation thresholds | Screening |
| `lib/ai/schemas.ts` | shared | Zod schemas for AI output + converter to Gemini JSON Schema; sanitisers | Parser, screening |
| `lib/ai/apply-parsed.ts`, `autofill.ts`, `profile-match.ts` | backend | Applying approved extraction to the profile (duplicate-safe); candidate autofill with a daily limit of 6 runs | Review API, `/api/me/autofill` |
| `lib/notifications/*` | backend | Event catalogue, config, e-mail templates (HTML), outbox dispatcher, n8n auth | Triggered after mutations; `/api/n8n/dispatch` |
| `lib/analytics/*`, `lib/reports/*` | backend | Metrics, funnel, job performance; report building, CSV and PDF writers | `/hr/reports`, `/api/reports/*` |
| `lib/queries/hr-overview.ts`, `dashboard.ts` | backend | Dashboard stats, applicant lists, decision groups | HR dashboard, candidates, decisions |
| `lib/users.ts` | backend | User listing, rename, role change (hr ⇄ candidate), ban/unban, "last active HR" protection | `/api/users/*`, `/hr/users` |
| `lib/audit.ts`, `lib/activity.ts` | backend | Writes `audit_logs`; builds the activity feed | Admin APIs, logs page |
| `lib/settings.ts` | backend | Read/update `app_settings` | Settings page, job form, reports |
| `lib/navigation.ts` | shared | Menus for the three workspaces | Shells |
| `lib/queries/screening.ts` | backend | **Not imported anywhere** (dead code that uses the legacy `resumes` bucket) | none |

## 2.4 `components/`

Feature-grouped React components. Most are client components that call the APIs above.

| Folder | Contents |
|---|---|
| `components/ui/` | Design-system primitives: button, card, badge, modal, table, toast, pagination, stat card, donut chart, etc. |
| `components/layout/` | HR shell (sidebar), portal shell, mobile drawer, sub-tabs |
| `components/jobs/` | Job form (with screening weights), table, filters, lifecycle actions |
| `components/candidates/` | Candidate tables, create form, profile sections editor, resume manager |
| `components/ai/` | Parse controls, parsing review, run-screening, score breakdown, screening history |
| `components/pipeline/` | Kanban board (drag and drop), stage select, status-change dialogs (reject/select/reopen), notes |
| `components/interviews/` | Scheduling form, calendar, lists, actions (cancel/complete), feedback form, decision panel, interviewer manager |
| `components/portal/` | Auth forms, Google button, role switcher, apply flow, resume autofill review |
| `components/analytics/`, `components/logs/`, `components/notifications/`, `components/users/`, `components/settings/` | Reports, activity filters, retry/resync buttons, user actions, settings form |
| `components/marketing/` | Landing page sections and animations |

## 2.5 `supabase/migrations/`

The migrations are the **real specification** of the data model and of most business rules. Run them in order.

| File | What it adds |
|---|---|
| `0001_initial_schema.sql` | Original schema: departments, job postings, candidates, applications, status history, interviewers, availability slots, interview bookings, legacy n8n AI path, legacy `resumes` bucket, seed data |
| `0002_phase2_jobs_dashboard.sql` | `profiles` + `user_role` (`admin`, `hr`, `candidate`), new-user trigger, `is_hr()`, rename to `jobs`, job lifecycle (`draft/published/closed/archived`), job fields and screening weights, dashboard summary, first RLS policies and grants |
| `0003_phase3_candidates_resumes.sql` | Candidate profile sections, `candidate_resumes`, primary-resume rules, candidate self-service RLS, `claim_candidate_profile()`, storage buckets and policies |
| `0004_phase4_ai_screening.sql` | `resume_parsing_results`, `resume_parsing_reviews`, `resume_screenings`, `apply_parsed_profile()` |
| `0005_phase5_pipeline.sql` | New 8-stage `application_status`, `change_application_status()`, notes, rejections, `submit_application()`, candidate views, applications made undeletable |
| `0006_phase6_interviews.sql` | `interviewer` role, interviews, assignments, feedback, history, decisions, interview events, all interview procedures, interviewer and candidate views |
| `0007_phase7_notifications.sql` | `email_outbox`, `email_logs`, e-mail triggers, retry/backoff functions |
| `0008_phase7_single_workflow.sql` | Single n8n workflow: Google Sheets status columns, `email_record_delivery()` |
| `0009_phase8_reports_admin.sql` | `audit_logs`, `app_settings`, `hr_activity_log` view |
| `0010_resume_autofill.sql` | LinkedIn/GitHub/portfolio links; certification expiry and credential id; updated `apply_parsed_profile()` |
| `0011_interviewer_accounts.sql` | **Overwritten in the repository** (see 1.1). Recovered content: interviewer invitations, `link_interviewer_account()`, `interview_feedback_revisions`, stricter `submit_interview_feedback()`, "newly assigned" interviewer e-mail, read-only `interviewers` table for browsers, deactivation of unused demo interviewers |

## 2.6 Other folders

| Path | Purpose |
|---|---|
| `n8n/workflows/hirewise-centralized-automation.json` | The n8n workflow to import (webhook → validate → de-duplicate → route → Sheets upserts → Gmail → respond; plus a 5-minute schedule) |
| `n8n/generate-workflows.mjs` | Regenerates the workflow JSON (`npm run n8n:generate`) |
| `n8n/sheets-template/*.csv` | Header rows for the four Google Sheets tabs: Candidates, Applications, Interviews, Hiring Records |
| `n8n/credentials.example.json` | Placeholder Header Auth credentials |
| `scripts/setup-hr-admin.mjs` | Creates/updates the first HR or admin login (`npm run setup:hr-admin`) |
| `scripts/render-email-previews.mjs` | Renders every e-mail template to HTML files for review (`npm run email:preview`) |
