# HireWise — Complete Project Architecture & Operations Manual

---

Generated from `docs/manual/*.md` by `docs/tools/build-manual.mjs`. Audit date: 19 December 2026. Edit the chapter files, not this file.

---

# 1. Project Overview

## 1.1 About this manual

This manual describes HireWise **as it is implemented in the source code**. I audited it on 19 December 2026. Every role, table, status, route and rule below was taken from the source files, mainly `supabase/migrations/*.sql`, `lib/**`, `app/**` and `proxy.ts`.

Labels used in this manual:

| Label | Meaning |
|---|---|
| **IMPLEMENTED** | Present in code and wired into the application. |
| **PARTIALLY IMPLEMENTED** | Present, but incomplete or limited in an important way. |
| **NOT IMPLEMENTED** | Does not exist in the code. Any mention is a recommendation, not a feature. |
| **NEEDS VERIFICATION** | Could not be confirmed from the repository alone, for example because it depends on your live Supabase or n8n configuration. |

> **IMPORTANT — Migration 0011 is missing from the repository.**
> `supabase/migrations/0011_interviewer_accounts.sql` currently contains only three characters (`chc`). The real migration (interviewer invitations, feedback revision history, stricter feedback rules, the "newly assigned" interviewer e-mail and the 0011 least-privilege change) was recovered into a temporary copy outside the project. The application code (`lib/interviews/accounts.ts`, the feedback API and the interviewer pages) **depends on 0011**. Wherever this manual describes 0011 behaviour it is marked **(0011)**. Whether 0011 has been applied to your live database is **NEEDS VERIFICATION**. See chapter 14.

## 1.2 What HireWise is

HireWise is a web-based **applicant tracking and recruitment management system**. One organisation uses it to:

- publish job openings;
- let candidates create accounts, build a profile, upload resumes and apply;
- read resumes with AI (Google Gemini) and turn them into structured profile data;
- compare a candidate with a job, giving an explainable match score that HR reviews (the AI never decides);
- move each application through a fixed pipeline of eight stages;
- schedule interviews with one or more interviewers and collect structured feedback;
- record final hiring decisions;
- send e-mail notifications (through n8n and Gmail) and keep a Google Sheets copy of key records;
- report on recruitment activity (dashboards, analytics, CSV/PDF reports, audit logs).

## 1.3 The problem it solves

Without a system like this, hiring usually happens across spreadsheets, inboxes and calendar invites. HireWise keeps all of it in one database, with:

- **one record per application**, plus a permanent history of every stage change;
- **consistent rules** enforced by the database, for example "a rejection needs a category and a reason" or "you cannot make a final decision while an interview is still scheduled";
- **assistance from AI** for reading resumes and gathering evidence. The score itself is calculated by fixed, documented rules, and a human makes every decision;
- **automatic, de-duplicated notifications** to candidates, interviewers and HR.

## 1.4 Who uses it

| User | Workspace | URL prefix |
|---|---|---|
| HR staff (database roles `hr` and `admin`) | HR workspace | `/hr/...` |
| Interviewers (database role `interviewer`, or an HR user who is also on a panel) | Interviewer workspace | `/interviewer/...` |
| Candidates (database role `candidate`) | Candidate portal | `/portal/...` |
| Visitors (not signed in) | Marketing site and public job listing | `/`, `/portal/jobs` |

Chapter 3 describes each role in detail.

## 1.5 Technology stack

| Layer | Technology (version from `package.json`) | Used for |
|---|---|---|
| Web framework | **Next.js 16.4.6** (App Router, Turbopack, `cacheComponents`, `partialPrefetching`) | Pages, server components, API route handlers |
| UI | **React 19.3**, **Tailwind CSS 4.3** (through `@tailwindcss/turbopack`), `lucide-react` icons, **GSAP 3.15** (marketing animations) | Interface |
| Language | **TypeScript 5** | All application code |
| Validation | **Zod 4** | Every API request body and every AI response |
| Database and auth | **Supabase**: PostgreSQL, Supabase Auth, Supabase Storage; `@supabase/supabase-js` 2.x, `@supabase/ssr` 0.12 | Data, sign-in, sessions, file storage, Row Level Security |
| AI | **Google Gemini** through `@google/genai` 3.6. Default model `gemini-3.5-flash`, which can be overridden | Resume parsing and screening evidence |
| DOCX reading | **mammoth** 1.13 | Extracting text from Word resumes |
| Automation | **n8n** (cloud or self-hosted): one workflow with Gmail and Google Sheets nodes | Sending e-mail, syncing Google Sheets |
| Reports | Custom PDF writer (`lib/reports/pdf.ts`) and CSV writer (`lib/reports/csv.ts`) | Downloadable reports |

There is **no separate backend server**. The Next.js server is the backend: route handlers under `app/api/**` and server components that call Supabase directly.

## 1.6 How the parts fit together

```mermaid
flowchart TB
  subgraph B[Browsers]
    direction LR
    V[Candidate / visitor<br/>/portal]
    H[HR user<br/>/hr]
    I[Interviewer<br/>/interviewer]
  end
  subgraph N["Next.js server (this repository)"]
    P[proxy.ts<br/>session refresh + route gate]
    PG[Pages + API route handlers<br/>app/**]
    LIB[Business logic lib/**<br/>auth checks, validation]
    AI[lib/ai<br/>Gemini client + scoring]
    NS[lib/notifications<br/>outbox dispatcher]
  end
  subgraph S[Supabase]
    direction LR
    AUTH[Auth]
    DB[(PostgreSQL<br/>tables, RLS,<br/>procedures, triggers)]
    ST[(Storage<br/>resumes, avatars)]
  end
  GEM[Google Gemini API]
  N8N[n8n workflow<br/>Gmail + Google Sheets]
  B --> P --> PG --> LIB
  LIB -->|user client: RLS applies<br/>service client: server only| DB
  LIB --> ST
  LIB --> AUTH
  LIB --> AI --> GEM
  DB -->|triggers queue email_outbox| NS
  NS -->|POST event + secret header| N8N
  N8N -->|every 5 min: /api/n8n/dispatch| PG
```

**How the modules talk to each other:**

1. **Browser → Next.js.** Every request to `/hr`, `/interviewer`, `/portal`, `/api` and `/auth` first passes through `proxy.ts` (Next.js 16's name for middleware). The proxy refreshes the Supabase session cookie, signs out banned (deactivated) users, sends non-HR users away from `/hr`, and sends signed-out users away from `/interviewer`.
2. **Pages and APIs → Supabase.** The server uses three Supabase clients:
   - `createUserClient()` in `lib/supabase/user.ts` acts *as the signed-in user*, so Row Level Security (RLS) applies.
   - `getSupabaseAdmin()` in `lib/supabase/admin.ts` uses the **service-role key**, which bypasses RLS. It is used only after the server has checked that the caller is HR.
   - `getSupabasePublic()` in `lib/supabase/public.ts` is an anonymous client for public data.
3. **Business rules live in the database.** Status changes, interview scheduling, decisions and feedback all happen inside PostgreSQL functions (stored procedures). Triggers record history and queue e-mails in the same transaction. The TypeScript layer validates input, checks the caller, and calls those functions.
4. **AI.** `lib/ai/gemini.ts` is the only place that calls Gemini. Gemini returns structured JSON, which is validated with Zod and then either shown for HR review (parsing) or turned into a score by deterministic code (`lib/ai/scoring.ts`).
5. **E-mail.** Database triggers write rows into `email_outbox`. After the request finishes, `lib/notifications/service.ts` sends due rows to **one n8n webhook**. n8n updates Google Sheets, sends the Gmail message and replies with the result, which is stored in `email_logs`. n8n also calls back every 5 minutes so that failed sends are retried.

## 1.7 How Supabase is used

| Supabase feature | How HireWise uses it |
|---|---|
| **Auth** | E-mail and password sign-up and sign-in. Google OAuth sign-in (`/api/auth/oauth/google`). E-mail confirmation links. Interviewer invitations (`auth.admin.inviteUserByEmail`). Deactivation is done with a Supabase Auth *ban*. |
| **PostgreSQL** | All data: 29 tables in the repository migrations, plus 1 more in 0011. Also 13 views, about 50 functions and many triggers. |
| **Row Level Security** | Enabled on every application table. Candidates can reach only their own rows, interviewers only their assigned interviews, and HR everything (`is_hr()`). |
| **Stored procedures (RPC)** | Atomic business operations such as `submit_application`, `change_application_status`, `schedule_interview` and `record_interview_decision`. |
| **Storage** | Private buckets `candidate-resumes` (PDF/DOCX, 5 MB) and `candidate-avatars` (JPG/PNG/WebP, 2 MB). Files are stored under `<candidate_id>/...`. Downloads use 60-second signed URLs. A legacy bucket `resumes` is created by migration 0001 but is not used by the live code. |

## 1.8 How AI is integrated (summary)

- **Provider:** Google Gemini (`@google/genai`). The key is in `GEMINI_API_KEY` and the model in `GEMINI_MODEL` (default `gemini-3.5-flash`).
- **Two AI tasks:**
  1. **Resume parsing.** Gemini extracts structured profile data from a PDF or DOCX. The result goes to HR (or to the candidate, for autofill) for review before anything is saved to the profile.
  2. **Resume screening.** Gemini reports *evidence* for each job requirement (skill present, related or absent; experience relevance; whether the education requirement is met; project relevance). **The score is then calculated by deterministic TypeScript rules** using the job's own weights.
- **Always started by a person.** Nothing runs AI automatically when a resume is uploaded or an application is submitted. HR clicks **Parse with AI** or **Run screening**. A candidate can click **autofill** in the portal.
- **Advisory only.** No AI result changes an application's status.

Chapter 8 covers this in full.

---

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

---

# 3. Authentication, User Roles and Access Control

## 3.1 Roles that actually exist

The database enum `user_role` (migrations 0002 and 0006) has **exactly four values**. Each signed-in account has one row in `profiles` holding its role.

| Role (DB value) | Shown in UI as | Who should have it | How it is assigned |
|---|---|---|---|
| `admin` | **HR** | The first HR account created during setup | Only by `npm run setup:hr-admin` (`HR_ADMIN_ROLE`, default `admin`) or by editing `profiles` in the Supabase SQL editor. **No screen can grant `admin`.** |
| `hr` | **HR** | Recruiters and hiring managers who run hiring | An existing HR user grants it in **HR → User Management** (`POST /api/users/:id/role {role:"hr"}`), or the setup script with `HR_ADMIN_ROLE=hr` |
| `interviewer` | **Interviewer** | Staff who interview candidates but should not see the HR workspace | Set automatically by the database the first time someone signs in with the e-mail address of an interviewer record that HR created (`claim_interviewer_account()`), or when HR clicks **Invite** **(0011, `link_interviewer_account()`)** |
| `candidate` | **Candidate** | Job applicants | **Default for every new account.** Trigger `handle_new_user()` creates the profile with `role = 'candidate'` |

There is also the **anonymous visitor** (not signed in, Postgres role `anon`), who may only read published, public jobs and departments.

> **`admin` and `hr` are identical in practice.** Every check in the code treats them the same way: `is_hr()` in SQL, `getHrActor()` in TypeScript, and the UI label "HR". **No feature is reserved for `admin`.** HireWise has no separate super-admin panel. "Administration" in the HR menu (User Management, Email & Activity Logs, System Settings) is open to every HR user.

**Combining roles:** an HR or admin account can also be linked to an interviewer record. It keeps its HR role and can open the interviewer workspace as well (`claim_interviewer_account()` changes the role only for `candidate` accounts). A **candidate** account that already has a candidate profile **can never become an interviewer**; the database raises `HR409`, asking the person to use a separate work e-mail.

**Not implemented:** separate "Hiring Manager", "Recruiter", "Super Admin", per-department or read-only roles. Every HR user has the same full access.

```mermaid
flowchart TB
  A[New account<br/>sign-up / Google / invite] -->|handle_new_user| C[candidate]
  C -->|HR grants HR access<br/>/hr/users| H[hr]
  H -->|HR removes HR access| C
  S[setup:hr-admin script] --> AD[admin]
  C -->|first sign-in with e-mail of an<br/>HR-created interviewer record<br/>claim_interviewer_account| I[interviewer]
  C -->|HR clicks Invite 0011<br/>link_interviewer_account| I
  H -.->|can also be linked to an<br/>interviewer record, keeps hr| I
  AD -.->|same as hr everywhere| H
  style AD fill:#eef,stroke:#88a
```

## 3.2 How access is enforced: the four layers

| Layer | Where | What it does |
|---|---|---|
| **1. Proxy** | `proxy.ts` | Runs on `/hr*`, `/interviewer*`, `/portal/*`, `/api/*`, `/auth/*` and the sign-in pages. Refreshes the session cookie. Signs out **banned** (deactivated) users. `/hr*` requires role `hr` or `admin`, otherwise it redirects to `/hr-sign-in?error=forbidden`. `/interviewer*` requires any signed-in user. |
| **2. Server checks** | `lib/hr-auth.ts`, `lib/auth.ts`, `lib/interviews/interviewer.ts` | Every HR API calls `requireHrApi()` (401 if signed out, 403 if not HR). Every HR page calls `requireHrPage()`. Candidate APIs use `selfScope()`, which takes the candidate id **from the session, never from the URL**. Interviewer APIs use `requireInterviewerApi()`, which calls `claim_interviewer_account()`. Sensitive admin APIs also call `sameOriginOr403()`. |
| **3. Stored procedures** | SQL functions | Business procedures check the actor again, for example `change_application_status` (`HR403` if not hr/admin), `interview_require_hr`, `submit_interview_feedback` (must be assigned), and `submit_application` (must be the candidate). Most are executable **only by `service_role`**, so browsers cannot call them directly. |
| **4. Row Level Security** | Postgres RLS policies | Applies whenever the RLS-bound user client is used. Candidates see only rows where `candidate_id = current_candidate_id()`. Interviewers see only their own assignments and feedback. HR (`is_hr()`) can read everything. Storage objects follow the same rules. |

> **Hiding a button is never the protection.** Every action in the matrix below is checked on the server (layer 2), and most again in the database (layers 3 and 4). Calling an HR API directly from a candidate session returns `403 This account doesn't have HR access.`

## 3.3 Role–permission matrix

Key: ✅ allowed · ❌ refused · 👁 own records only · — not applicable. The **Enforced by** column uses the layer numbers from 3.2.

### Pages and workspaces

| Area | Visitor | Candidate | Interviewer | HR / admin | Enforced by |
|---|---|---|---|---|---|
| Landing page `/`, public job list `/portal/jobs` | ✅ | ✅ | ✅ | ✅ | none (public) |
| Candidate portal pages (`/portal/dashboard`, profile, resume, applications, interviews) | ❌ → sign-in | 👁 | ❌¹ | ❌¹ | 2 (`requireCandidate` + `claim_candidate_profile`) |
| Interviewer workspace `/interviewer/*` | ❌ → sign-in | ❌² | 👁 | ✅ if linked to an interviewer record | 1, 2 (`claim_interviewer_account`) |
| HR workspace `/hr/*` | ❌ → `/hr-sign-in` | ❌ forbidden | ❌ forbidden | ✅ | 1, 2 |

¹ `claim_candidate_profile()` raises `HR403 Only candidate accounts have a candidate profile` for non-candidate roles.
² A candidate account is refused unless HR created an interviewer record with that e-mail **and** the account has no candidate profile.

### Actions and records

| Action | Candidate | Interviewer | HR / admin | Enforced by |
|---|---|---|---|---|
| Sign up for an account | ✅ (becomes candidate) | — (invited) | — (granted) | Supabase Auth |
| View / edit own profile, sections, avatar | 👁 | ❌ | ✅ any candidate | 2 + RLS `owner manage` / `hr manage` |
| Change own e-mail, account link or candidate status | ❌ | ❌ | ✅ | trigger `candidate_protect_columns` |
| Upload / replace / delete resume, set primary | 👁 | ❌ | ✅ any candidate | 2 + RLS + storage policies |
| Run AI autofill on own resume | 👁 (6 runs / 24 h) | ❌ | — | 2 (`startAutofill`) |
| Browse published public jobs | ✅ | ✅ | ✅ (all jobs, any status) | RLS `public read published jobs` |
| Apply to a job | 👁 own resume, once per job | ❌ | ❌ (no "apply on behalf") | `submit_application()` |
| View own applications and stage history (no HR notes, no AI score) | 👁 | ❌ | ✅ all | views `my_applications`, `my_application_history` |
| View own interviews (no HR notes, no interviewer names) | 👁 | — | ✅ all | view `my_interviews` |
| Create / edit / publish / close / archive / delete-draft jobs | ❌ | ❌ | ✅ | 2 + job triggers |
| Create a candidate profile manually; edit/delete candidates | ❌ | ❌ | ✅ (delete only if no applications) | 2 + `candidate_delete_guard` |
| Parse resume with AI; review/approve/reject extraction | ❌ | ❌ | ✅ | 2 (`requireHrApi`) |
| Run AI screening | ❌ | ❌ | ✅ | 2 |
| Move applications between stages; reject; select; reopen | ❌ | ❌ | ✅ | 2 + `change_application_status()` |
| Add / edit / delete application notes | ❌ | ❌ | ✅ (edit/delete **own** notes only) | RLS `hr edit own notes` |
| Assign an application to an HR user | ❌ | ❌ | ✅ | `assign_application()` |
| Schedule / reschedule / cancel / complete interviews | ❌ | ❌ | ✅ | 2 + `interview_require_hr` |
| Record interview decision | ❌ | ❌ | ✅ | `record_interview_decision()` |
| View assigned interview, candidate profile and resume | ❌ | 👁 assigned only | ✅ | view `my_assigned_interviews` + server check |
| Submit / edit interview feedback | ❌ | 👁 own, assigned interviews only, after start, before final decision | ❌ (HR reads feedback, cannot write it) | `submit_interview_feedback()` |
| Read all feedback for an interview | ❌ | 👁 own | ✅ | RLS |
| Add / edit / deactivate interviewers; send invitations | ❌ | ❌ | ✅ | 2 (`sameOriginOr403` + `requireHrApi`) |
| Grant / remove HR access (`hr` ⇄ `candidate`) | ❌ | ❌ | ✅ others only; never yourself; never interviewer accounts; never the last active HR | `lib/users.ts` |
| Deactivate / reactivate accounts | ❌ | ❌ | ✅ others only; never the last active HR | `lib/users.ts` (Auth ban) |
| View / retry e-mails, resync Sheets, view activity log | ❌ | ❌ | ✅ | 2 |
| Download reports (CSV / PDF) | ❌ | ❌ | ✅ (audited) | 2 |
| Change system settings | ❌ | ❌ | ✅ | 2 |
| Delete an application, status-history row, interview, decision, audit log | ❌ | ❌ | ❌ **nobody** | immutability triggers |

## 3.4 Account creation

| Who | How | Code |
|---|---|---|
| **Candidate** | `/portal/sign-up` → `POST /api/auth/sign-up {full_name, email, password}` → Supabase `signUp` with a confirmation link back to `/auth/callback?next=/portal/dashboard`. Trigger `handle_new_user()` creates the `profiles` row (role `candidate`). On first portal visit, `claim_candidate_profile()` links an existing candidate record with the same **confirmed** e-mail (for example one HR created) or creates a new one. | `app/api/auth/sign-up/route.ts`, migration 0003 |
| **Candidate (Google)** | `POST /api/auth/oauth/google` returns the Google URL; Google → `/auth/callback?flow=oauth`. | `app/api/auth/oauth/google/route.ts` |
| **First HR / admin** | Fill `HR_ADMIN_EMAIL`, `HR_ADMIN_PASSWORD` (and optionally `HR_ADMIN_NAME`, `HR_ADMIN_ROLE`) and run `npm run setup:hr-admin`. The script creates or updates the Supabase Auth user, confirms the e-mail, sets the role, then signs in through RLS to verify. | `scripts/setup-hr-admin.mjs` |
| **More HR users** | The person signs up as a candidate and confirms their e-mail; then an HR user opens **HR → User Management → (user) → Give HR access**. | `POST /api/users/:id/role` |
| **Interviewer** | HR opens **Interviews → Interviewers → Add interviewer** (name, e-mail, designation, department, notifications on/off, optionally *send invite*). With **Invite (0011)**, Supabase e-mails an invitation link; the link signs the person in and sends them to `/interviewer/account?welcome=1` to choose a password. Without an invite, the person can sign up or use Google with the same address; the first visit to `/interviewer` links the account. | `app/api/interviewers/*`, `lib/interviews/accounts.ts` |

## 3.5 Login, sessions and logout

```mermaid
sequenceDiagram
  autonumber
  actor U as User
  participant A as /api/auth/sign-in
  participant S as Supabase Auth
  participant P as proxy.ts + pages
  U->>A: e-mail + password
  A->>S: signInWithPassword
  alt rejected
    S-->>A: error
    A-->>U: 401 wrong details / 403 unconfirmed / 423 deactivated
  else accepted
    S-->>A: session cookies
    A-->>U: role (read from profiles)
    U->>P: open the role's home page
    P->>S: getUser() verifies token
    P-->>U: page (HR area also re-checks role)
  end
```

- **Session storage:** Supabase session cookies, managed by `@supabase/ssr`. `proxy.ts` refreshes them on every matched request. Server code always calls `auth.getUser()`, which **verifies the token with the Supabase Auth server** rather than trusting the cookie.
- **Where each role lands** (`lib/auth-redirect.ts`): `hr`/`admin` → `/hr/dashboard`; `interviewer` → `/interviewer/interviews`; `candidate` → `/portal/dashboard`. A `next` parameter is honoured only when it points inside that role's area and is a same-site path.
- **E-mail links** (confirmation, invitation) arrive at `/auth/callback` (`verifyOtp` or `exchangeCodeForSession`). Links that put tokens in the URL fragment are completed by `/auth/confirm` → `POST /api/auth/session` (same-origin only).
- **Logout:** `POST /api/auth/sign-out` calls `supabase.auth.signOut()` and clears the cookies.
- **Deactivation:** HR → User Management → Deactivate sets a Supabase Auth ban of 876,000 hours (`lib/users.ts`). New sign-ins are refused with 423, and `proxy.ts` ends any session that is still open. Nothing is deleted.

## 3.6 Password reset

| Who | Status |
|---|---|
| Candidate, HR, admin | **NOT IMPLEMENTED in the application.** There is no "Forgot password" page or API. *General recommendation:* an operator can send a recovery e-mail from the Supabase dashboard (Authentication → Users), or re-run `npm run setup:hr-admin` for the HR admin account (it resets the password to `HR_ADMIN_PASSWORD`). |
| Interviewer | **IMPLEMENTED for signed-in interviewers:** `/interviewer/account` → `POST /api/interviewer/password {password, confirm}` sets the password after an invitation, or changes it later. A forgotten password is handled by HR sending the invitation again (**Invite**, 0011). |

## 3.7 What happens on an unauthorised attempt

| Attempt | Result |
|---|---|
| Signed-out user opens `/hr/...` | Redirect to `/hr-sign-in?next=/hr/...` |
| Candidate or interviewer opens `/hr/...` | Redirect to `/hr-sign-in?next=...&error=forbidden` |
| Signed-out user opens `/interviewer/...` | Redirect to `/interviewer-sign-in?next=...` |
| Signed-in account that is not an interviewer opens `/interviewer/...` | Page shows: "This account is not registered as an interviewer. Ask HR to add you." (`HR403`) |
| Deactivated interviewer record | "Your interviewer access has been deactivated. Contact HR if this is a mistake." |
| Non-HR session calls an HR API | `401` (signed out) or `403 This account doesn't have HR access.` |
| Interviewer requests an interview they are not assigned to | `404 Interview not found` (deliberately the same answer as "does not exist") |
| Candidate tries to change e-mail or status via the API | `403 Email, account link and status can only be changed by HR` |
| Cross-site POST to a privileged API | `403 Request refused.` (`sameOriginOr403`) |
| Direct database access with the anon key outside the rules | RLS returns no rows, or `permission denied` (mapped to HTTP 500 with a migration hint) |

---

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

---

# 5. Operational Guide: What to Do and When

This chapter is for the person who **runs HireWise day to day**. It describes only operations that exist in the code. Where the application already does something automatically, it is marked **AUTOMATIC** and you should not do it by hand.

## 5.1 Four kinds of operation

| Kind | Meaning | Examples |
|---|---|---|
| **AUTOMATIC** | Done by the database or server without anyone clicking | Status history rows; application confirmation e-mail; moving the application to `interview_scheduled` when an interview is booked; moving to `interview_completed`/`shortlisted` when the last interview is completed/cancelled; queuing all e-mails; retrying failed e-mails every 5 minutes (via n8n); linking a new screening to its application; linking a candidate/interviewer account on first sign-in |
| **MANUAL (HR)** | An HR user must do it in the HR workspace | Create/publish/close jobs; parse resumes; approve extractions; run screenings; move stages; reject; schedule/complete/cancel interviews; record decisions |
| **ADMINISTRATION (any HR user)** | HR tasks under the **Administration** menu. There is no separate administrator role: any `hr` or `admin` user can do them | Give/remove HR access; deactivate accounts; add/invite interviewers; retry e-mails; change settings |
| **EXTERNAL** | Done outside HireWise | Supabase dashboard (migrations, password recovery, backups), n8n (workflow publishing, Google credentials), Google Sheets/Gmail, Google AI Studio (Gemini key), hosting |

## 5.2 Before you start recruiting (one-time readiness check)

| # | Check | Where | Expected result |
|---|---|---|---|
| 1 | All migrations 0001–0011 applied in order **(0011 must be restored first, see 1.1)** | EXTERNAL: Supabase SQL editor | No "required table is missing" errors anywhere in HR |
| 2 | At least one HR login exists | `npm run setup:hr-admin`, then sign in at `/hr-sign-in` | Lands on `/hr/dashboard` |
| 3 | Organisation name, contact e-mail, default pass score set | **System Settings** | Values saved (audited) |
| 4 | Departments exist | Seeded by 0001 (Engineering, Data & Analytics, Design, Marketing, Human Resources, Finance). **No departments screen exists**; add others in the SQL editor | Department list in the job form |
| 5 | Gemini configured | `GEMINI_API_KEY` in the server environment | **Parse with AI** works; otherwise "AI is not configured…" |
| 6 | E-mail configured | `N8N_WEBHOOK_URL`, `N8N_WEBHOOK_SECRET`, `HIREWISE_CALLBACK_SECRET`, `HIREWISE_APP_URL`, workflow published in n8n | **Email & Activity Logs** shows no configuration problems |
| 7 | Delivery mode chosen | `EMAIL_DELIVERY_MODE=test` (all mail goes to `EMAIL_TEST_RECIPIENT`) while testing; `live` for real use | Matches your intent |
| 8 | Interviewers added (and invited) | **Interviews → Interviewers** | Each interviewer is active, has the correct **work** e-mail, and notifications are on |
| 9 | Supabase Auth e-mail settings | EXTERNAL: Supabase → Authentication | Confirmation and invite e-mails arrive; redirect URLs include your site URL |

## 5.3 Daily workflow

```mermaid
flowchart TB
  subgraph AM[Start of day]
    direction TB
    M[1. Dashboard] --> E[2. Email & Activity Logs:<br/>retry failed e-mails]
    E --> N[3. Pipeline 'Applied':<br/>read new applications]
    N --> P[4. Parse + approve resumes]
    P --> S[5. Run AI screening]
  end
  subgraph PM[Through the day]
    direction TB
    R[6. Shortlist / reject<br/>with reasons] --> I[7. Schedule interviews]
    I --> C[8. Mark finished interviews completed]
    C --> F[9. Chase missing feedback]
    F --> D[10. Record decisions]
    D --> J[11. Close filled / expired jobs]
  end
  S --> R
```

### Operation cards

Each card lists: responsible role · where · input · output · database impact · next action.

**1. Check the dashboard** (MANUAL, daily)
- **Who / where:** HR · `/hr/dashboard`
- **Input:** none
- **Output:** Active jobs, total applicants (people), upcoming interviews, selected candidates, upcoming interview list
- **DB impact:** read only
- **Next:** open whichever area needs attention

**2. Check failed e-mails** (ADMINISTRATION, daily)
- **Who / where:** HR · **Email & Activity Logs** (`/hr/logs`)
- **Input:** filter by status *Failed* / *Retry scheduled*
- **Output:** each event's recipient, error and Sheets status
- **DB impact:** **Retry** → `email_retry()` re-queues the row (`POST /api/notifications/:eventId/retry`). **Resync records** → Sheets only, no e-mail (`POST /api/notifications/:eventId/resync`).
- **Next:** if errors persist, see chapter 12

**3. Process new applications** (MANUAL, daily or as they arrive)
- **Who / where:** HR · **Candidates** (`/hr/candidates`) or **Recruitment Pipeline** → column *Applied*
- **Input:** none
- **Output:** the list of new applications
- **DB impact:** none until you act
- **Next:** open the candidate, read the CV (signed link, valid 60 seconds), then decide whether to parse or screen

**4. Parse a resume with AI** (MANUAL, when you need structured data or a screening)
- **Who / where:** HR · candidate page → resume → **Parse with AI**
- **Output:** extraction in *Review required*
- **DB impact:** `resume_parsing_results` row
- **Next:** **review it**: approve the sections to copy into the profile, or reject it. Screening requires a parse that has *not* been rejected.

**5. Run AI screening** (MANUAL, after a parse)
- **Who / where:** HR · application page → **Run AI screening**
- **Output:** score 0–100, coverage %, recommendation, breakdown
- **DB impact:** new `resume_screenings` row (immutable); `applications.screening_id` updated; e-mail to you
- **Next:** read the *verification points* and missing required skills, then decide manually. Re-running creates a new record and the old one is kept.

**6. Change a candidate's stage** (MANUAL)
- **Who / where:** HR · **Recruitment Pipeline** (drag) or the application page
- **Input:** target stage; note; rejection category and reason
- **Output:** card moves; candidate is e-mailed for shortlist / reject / select
- **DB impact:** `applications`, `application_status_history`, `application_rejections`
- **Next:** schedule interviews for shortlisted candidates. **Do not drag into the interview columns**; scheduling does that automatically (see 4.4).

**7. Schedule an interview** (MANUAL)
- **Who / where:** HR · **Interviews → Schedule interview**
- **Input:** round, type, time, time zone, link/location, instructions, HR notes, panel
- **Output:** interview created; candidate and panel e-mailed
- **DB impact:** `interviews`, `interview_assignments`, `interview_history`, status → `interview_scheduled`
- **Next:** reschedule through **Edit** (a reason is required; everyone is e-mailed again). Cancel with a reason (**no e-mail is sent**: tell people yourself).

**8. Mark the interview completed** (MANUAL, right after it ends)
- **Who / where:** HR · interview page → **Mark as completed**
- **Output:** interview `completed`; application → `interview_completed` when no other interview is scheduled (AUTOMATIC)
- **DB impact:** `interviews`, `interview_history`
- **Next:** feedback. The **Interviews** page shows counters for *awaiting completion* (scheduled but already ended) and *pending feedback*.

**9. Record interview feedback** (MANUAL, by the **interviewer**)
- **Who / where:** Interviewer · `/interviewer/interviews/[id]`
- **Input:** five ratings, strengths, weaknesses, notes, recommendation
- **Output:** HR sees the feedback summary on the interview page
- **DB impact:** `interview_feedback` (+ `interview_feedback_revisions` in 0011)
- **Next:** feedback opens once the interview has **started** and locks once a final decision is recorded. HR cannot write feedback for an interviewer.

**10. Record the decision** (MANUAL)
- **Who / where:** HR · interview page decision panel, or **Hiring Decisions**
- **Input:** decision and reason (category for rejection)
- **Output:** `selected`/`rejected` + e-mail; or `next_round`/`on_hold` recorded with no status change
- **DB impact:** `interview_decisions`, status history, rejections
- **Next:** for `next_round`, schedule the next round. For `selected`, carry out offer and onboarding **outside HireWise** (not implemented).

**11. Close a job** (MANUAL, when filled or past its deadline)
- **Who / where:** HR · job page → **Close**
- **Output:** job no longer accepts applications
- **DB impact:** `jobs.status = 'closed'`, `closed_at`
- **Next:** **Archive** to hide it from active lists. A job whose deadline has passed **stops accepting applications automatically** (`submit_application` checks the deadline), but its status stays `published` until you close it.

## 5.4 When should I…? (quick answers)

| Question | Answer from the implementation |
|---|---|
| …create a job? | When the opening is approved. Save as **draft** while details are pending; publish only when the required skills, weights and deadline are final. Once it has applications, it can no longer go back to draft. |
| …update the pipeline? | Whenever you make a decision about an application. Stage changes are the record of your decisions and they trigger candidate e-mails. |
| …review resumes? | As applications arrive. Nothing reviews them automatically. |
| …trigger AI evaluation? | After the resume has been parsed (and ideally approved), when you want a structured comparison. It is optional and advisory. |
| …review a candidate manually? | **Always.** Every stage change is manual. The AI never shortlists or rejects. |
| …change a status? | After reviewing (shortlist/reject), never for interview stages (those follow scheduling), and for selected/rejected through the decision panel after interviews. |
| …enter interview details? | When scheduling, at least a few days ahead. Instructions are visible to the candidate; *HR notes* are not. |
| …record feedback? | Interviewers: straight after the interview (it opens at the start time). |
| …shortlist or reject? | After review, and after screening if you ran it. A rejection always needs a category and a reason of at least 10 characters. |
| …check the dashboard? | Daily, plus **Reports & Analytics** weekly. |
| …involve an administrator? | Granting/removing HR access, deactivating accounts, adding interviewers and settings can be done by **any HR user**. Restoring migrations, recovering passwords, changing API keys and fixing n8n credentials are **EXTERNAL** and need someone with Supabase / n8n / hosting access. |

## 5.5 Checklists

<!-- These checklists are also exported to HireWise_Operational_Checklists.md -->

### A. Daily operations

- [ ] Sign in at `/hr-sign-in` and open **Dashboard**.
- [ ] **Email & Activity Logs**: no *Failed* rows, or retry them. No configuration warnings.
- [ ] **Pipeline → Applied**: open each new application. Read the CV.
- [ ] Parse and approve resumes you need structured data for.
- [ ] Run AI screening where helpful. Read the verification points.
- [ ] Move reviewed applications: shortlist or reject (category + reason).
- [ ] **Interviews**: schedule shortlisted candidates. Check for conflict warnings.
- [ ] **Interviews** counters: mark ended interviews **completed**; chase **pending feedback**.
- [ ] **Hiring Decisions**: record outcomes for interviews with complete feedback.
- [ ] **Jobs**: close jobs that are filled or past their deadline.

### B. Starting a new recruitment campaign

- [ ] Confirm the department exists (otherwise add it in the Supabase SQL editor; there is no UI for this).
- [ ] **Jobs → Create job**: fill every field. Add **required skills** (at least 1) and optional skills.
- [ ] Set the **minimum passing score** and the **four weights (total = 100)** to reflect what matters for this role.
- [ ] Choose visibility **Public** (internal jobs cannot be applied to through the portal).
- [ ] Set an application deadline (today or later).
- [ ] Save as draft, review, then **Publish**.
- [ ] Check the job appears at `/portal/jobs` (signed out).
- [ ] Confirm the interviewers for this role exist, are active and invited.

### C. Processing new applications

- [ ] Open each new application (status `applied`).
- [ ] Download/read the submitted resume.
- [ ] Optional: move to `screening` / `under_review` to show it is being handled (no e-mail).
- [ ] Optional: assign it to an HR colleague (**Assignee**).
- [ ] Add notes for colleagues (only HR sees them; you can edit/delete only your own).
- [ ] Decide: shortlist (e-mail), reject (category + reason, e-mail), or keep under review.

### D. Reviewing AI evaluations

- [ ] Make sure the parse used for the screening was **approved** in review (the screening shows *evidence source: approved / unreviewed*).
- [ ] Check **evidence coverage**. Low coverage means criteria could not be assessed and were left out of the score.
- [ ] Read the per-criterion explanation and the missing **required** skills.
- [ ] Remember: *absent* means "no evidence in the resume", not "the candidate lacks the skill".
- [ ] Treat the recommendation as advice. Thresholds: strong ≥ 75 with coverage ≥ 70 and no missing required skill; potential ≥ 50; otherwise low.
- [ ] Note the verification points to ask about in the interview.
- [ ] If the job's requirements changed, re-run the screening (the old result is kept with its job snapshot).

### E. Managing interviews

- [ ] Schedule only `shortlisted` applications (or ones already in the interview stage).
- [ ] Online: include the meeting link. On-site: include the location.
- [ ] Put candidate-facing guidance in **Instructions** and internal notes in **HR notes**.
- [ ] Select interviewers whose e-mail is their real work address and who have notifications on.
- [ ] Resolve conflict warnings, or knowingly allow them.
- [ ] To change time, panel, link or location, use **Edit** with a reason (everyone is e-mailed).
- [ ] To cancel, give a reason **and inform the candidate and panel yourself** (no cancellation e-mail exists).
- [ ] After the interview, **Mark as completed**.
- [ ] Make sure every panel member submits feedback.

### F. Completing a recruitment cycle

- [ ] Every interviewed candidate has a decision: **selected** or **rejected** (rejection with category + reason).
- [ ] No interviews remain *scheduled* for the job's applications.
- [ ] Applications still in early stages: reject with a reason (for example `requirements_mismatch` "Position filled").
- [ ] **Close** the job, and later **Archive** it.
- [ ] **Reports & Analytics → Download reports**: export the *Recruitment Summary*, *Job Performance* and *Hiring Decisions* reports (CSV/PDF) for your records.
- [ ] Carry out offer and onboarding outside HireWise.
- [ ] Optional: deactivate interviewer records that are no longer needed (**Interviews → Interviewers**, set inactive).

---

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

---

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

---

# 8. AI and Resume Processing

## 8.1 Provider, model and configuration

| Item | Value | Source |
|---|---|---|
| Provider | Google Gemini, through the official SDK `@google/genai` | `lib/ai/gemini.ts` |
| API key | `GEMINI_API_KEY`. Server-only; must **never** have a `NEXT_PUBLIC_` prefix | `lib/env.ts` |
| Model | `GEMINI_MODEL`, default **`gemini-3.5-flash`** | `lib/env.ts` |
| Timeout | `GEMINI_TIMEOUT_MS`, default **90,000 ms** | `lib/env.ts` |
| Output mode | `responseMimeType: application/json` + `responseJsonSchema` (generated from the Zod schemas); `temperature: 0` | `generateStructured()` |
| Retries | Up to 3 attempts. Transient errors (429, timeout, 5xx, network) retry with exponential backoff (1 s base; 4 s for rate limits). An invalid response is retried once. Configuration errors and blocked content are never retried. | `gemini.ts` |
| Prompt versions | Parsing: `parse-v2`. Screening: `screening-v1`. Both are stored with every result. | `lib/ai/prompts.ts` |

If the key is missing, every AI endpoint returns **503** with "AI is not configured. Add GEMINI_API_KEY to the server environment.". The UI shows a configuration alert (`components/ai/ai-config-alert.tsx`).

## 8.2 Resume content extraction

`lib/ai/resume-content.ts`:

1. Downloads the file from bucket `candidate-resumes`, using the path stored in the database. User-supplied URLs are never fetched.
2. Re-checks that the file is ≤ 5 MB and that its magic bytes match its type.
3. Prepares the content according to its format:

   | Format | How it is sent to Gemini |
   |---|---|
   | **PDF** | As-is, as an inline document. Gemini reads the PDF itself, including its layout. |
   | **DOCX** | Text extracted with **mammoth** (`extractRawText`), blank lines collapsed, truncated to **60,000 characters**. Text shorter than 40 characters is rejected as unreadable. |
   | Anything else (DOC, images, TXT, …) | **Not supported.** Refused at upload. |

4. Marks all document content as **untrusted** and wraps it in `<<<BEGIN RESUME (untrusted content)>>> … <<<END RESUME>>>`. Any `<<<` or `>>>` inside the document is neutralised.

**Scanned (image-only) PDFs:** there is no separate OCR step. Whether Gemini can read the text in a scanned PDF depends on Gemini itself, so this is **NEEDS VERIFICATION** for your files.

## 8.3 Parsing: how candidate information is structured

The system prompt (`PARSING_SYSTEM`) tells Gemini to:

- extract only what is explicitly stated, and never guess;
- never extract date of birth, age, gender, nationality, religion, marital status or photos;
- use `YYYY-MM` / `YYYY` dates;
- keep technical skills, tools, soft skills and languages separate;
- build profile URLs only from handles written in the resume.

The output must match `parsedResumeSchema` (`lib/ai/schemas.ts`):

| Group | Fields |
|---|---|
| `personal_information` | name, e-mail, phone, location, headline, LinkedIn/GitHub/portfolio URLs |
| Text | `professional_summary` (≤ 5000), `career_objective` (≤ 2000), `total_experience_years` (0–60 or null) |
| Skill lists | `technical_skills` (≤ 60), `tools`, `soft_skills`, `languages` |
| `education[]` | level, degree, institution, field of study, start/end, grade |
| `work_experience[]` | company, title, employment type, start/end, `currently_working`, description, achievements |
| `projects[]` | name, description, technologies, URL |
| `certifications[]` | name, issuer, issue date, expiry date, credential id/URL |
| Other lists | achievements, awards, publications, courses |

The reply is validated with Zod, then `sanitizeParsedResume()` cleans it. The parsing row becomes **`review_required`**.

**Human review is required before profile data changes.** HR opens the extraction, edits it if needed, ticks the sections to apply (`personal`, `summary`, `skills`, `education`, `experience`, `projects`, `certifications`), and approves. `apply_parsed_profile()` then writes the data in one transaction, skipping duplicates. HR can instead **reject** the extraction, which blocks it from being used in screening. The candidate autofill flow works the same way, with the candidate choosing field by field.

## 8.4 Screening: matching a candidate to a job

```mermaid
flowchart TD
  A[HR clicks Run AI screening] --> B{GEMINI_API_KEY set?}
  B -- no --> X1[503 not configured]
  B -- yes --> C[Load job config<br/>validateWeights: integers, total 100]
  C -- invalid --> X2[422 fix weights]
  C --> D[Load evidence:<br/>application's resume or primary resume<br/>latest parse in review_required/completed]
  D -- none / rejected --> X3[422 parse first / re-parse]
  D --> E[Prefer HR-approved data,<br/>else unreviewed extraction]
  E --> F[(Insert resume_screenings<br/>status processing<br/>+ job snapshot + rules)]
  F --> G[Gemini: SCREENING_SYSTEM<br/>job brief + professional evidence only<br/>no name / contact details]
  G -- error --> X4[(status failed<br/>error_code, message)]
  G --> H[Zod validate + sanitizeAssessment]
  H --> I[scoreScreening — deterministic code]
  I --> J[(status completed:<br/>scores, coverage, skills,<br/>recommendation, analysis)]
  J --> K[Trigger link_screening →<br/>applications.screening_id]
  J --> L[Trigger → e-mail to requesting HR user]
```

**What Gemini receives:**

- A **job brief**: title, summary, description, responsibilities, qualifications, required/optional skills, experience range, education requirement, extra screening criteria.
- **Professional evidence only**: headline, summary, objective, years, skills, work history (title, organisation, dates, description), education (level, degree, field, end date), projects, certifications, achievements.
- **Never**: the candidate's name, e-mail, phone or location (`professionalEvidence()` leaves them out).

The screening prompt also carries the **fairness rule**: assess only job-related qualifications; never use protected characteristics; never penalise gaps, career changes or missing information.

**What Gemini returns** (`screeningAssessmentSchema`), which is evidence and not scores:

- `present` / `related` / `absent` with a short piece of evidence, for **every** required and optional skill;
- experience: relevant years (or null) and relevance (`high`, `medium`, `low`, `none` or `unknown`);
- education: whether the requirement is met (`yes`, `partial`, `no`, `not_required` or `unknown`) and a reason;
- projects: each project's relevance;
- up to 8 strengths and up to 8 **verification points** for the interview.

## 8.5 Scoring: deterministic code, not AI

The scores come from **`lib/ai/scoring.ts`** (`screening-v1`). This code never calls the AI, so the same evidence always produces the same score.

| Criterion | Rule |
|---|---|
| **Technical skills** | Each skill: present = 1, related = 0.5, absent = 0. Score = 75 % × average of required skills + 25 % × average of optional skills (or whichever list exists) × 100. A skill listed in the resume's own skills section is never counted as absent. If the job lists no skills, this criterion is **not applicable**. |
| **Experience** | Years factor = min(1, relevant years ÷ job minimum), or 1 if the minimum is 0. Relevance factor: high 1, medium 0.75, low 0.4, none 0.1. Score = 60 % years + 40 % relevance (or whichever is known) × 100. Exceeding the range is **not** penalised. No work history and no years means **unavailable** (not zero). |
| **Education** | yes 100, partial 60, no 20. No requirement on the job means **not applicable**. Unknown means **unavailable**. |
| **Projects** | Relevance: high 100, medium 70, low 35, none 10. Score = 70 % best project + 30 % average of the top three. Projects listed but none relevant = 10. No projects means **unavailable**. |

- **Overall score** = the weighted average of the *assessed* criteria only, using the job's weights. Not-applicable and unavailable criteria are left out of the calculation.
- **Evidence coverage** = (weight of assessed criteria ÷ weight of applicable criteria) × 100.
- If nothing could be assessed, the screening fails with "There isn't enough information in the resume to assess any weighted criterion for this job."

**Recommendation** (thresholds in `RULES`):

| Recommendation | Condition |
|---|---|
| `strong_match` | overall ≥ **75**, coverage ≥ **70**, and **no** required skill absent |
| `potential_match` | overall ≥ **50** |
| `low_match` | otherwise |

`meetsPassThreshold` is overall ≥ the job's `min_passing_score`. It is shown to HR and does **not** change the status.

### Worked example (dummy numbers)

The job weights are technical 50 / experience 20 / education 15 / projects 15. The job has no education requirement.

| Criterion | Evidence | Score |
|---|---|---|
| Technical | 2 required skills (1 present, 1 related) → average 0.75; 1 optional skill, present → 1 | 0.75 × 0.75 + 0.25 × 1 = **81.3** |
| Experience | 1 relevant year vs 2 required → 0.5; relevance medium → 0.75 | 0.6 × 0.5 + 0.4 × 0.75 = **60** |
| Education | No requirement on the job | not applicable |
| Projects | Best project high (100); top three 100, 70, 35 (average 68.3) | 0.7 × 100 + 0.3 × 68.3 = **90.5** |

**Overall** = (81.3 × 50 + 60 × 20 + 90.5 × 15) / 85 = **77.9**. Coverage = 85/85 = 100 %.

The recommendation is **strong_match**: overall ≥ 75, coverage ≥ 70, and no required skill is *absent*. A "related" skill counts as half, but it is not absent. If the second required skill had been absent instead, the technical score would drop to 62.5, the overall to about 66.9, and the recommendation to **potential_match**.

## 8.6 Errors and repeated runs

| Situation | Behaviour |
|---|---|
| Missing or rejected API key | `not_configured` → 503 |
| Rate limit / timeout / Gemini outage | Retried automatically, then stored as `failed` with `rate_limited` / `timeout` / `unavailable` → 502. HR can run it again. |
| Invalid or incomplete JSON from Gemini | `malformed_response` (retried once) |
| Content blocked by Gemini | `blocked` |
| Unreadable or corrupt file | Parsing: `invalid_file` → 422, and the **candidate is e-mailed** to upload a better file |
| Repeat parse | Blocked while one is running (unique index). A finished parse runs again only with **Re-parse** (`force`). A failed parse is retried on the same row. |
| Repeat screening | Always allowed. Each run is a **new immutable record** with its own job snapshot, so history stays comparable. Only one can be in flight at a time. |
| Candidate autofill limit | 6 AI attempts per 24 hours per candidate (429 after that) |
| Malicious instructions inside a resume | The prompts tell Gemini to treat the resume as data and ignore any instructions in it. The scoring is code, so the AI cannot change the formula. |

## 8.7 Limitations

- AI is **never automatic**: no parsing on upload and no screening on application. *Recommendation:* add optional auto-parse if the volume grows.
- No bulk or batch screening of all applicants for a job (each screening is one click).
- No OCR step for image-only PDFs. `.doc`, `.rtf` and images are not supported.
- Skill matching depends on Gemini's judgement of "related". The 75/25 weighting is fixed in code.
- Experience uses only the job's **minimum** years. The maximum is not used for scoring.
- AI results are visible only to HR. Candidates never see scores.
- Cost and usage of the Gemini API are not tracked inside HireWise.

---

# 9. Notifications and External Integrations

## 9.1 Integration overview

| Integration | Purpose | Configured by | Direction |
|---|---|---|---|
| **Supabase Auth e-mails** | Sign-up confirmation, confirmation resend, interviewer invitation (0011) | Supabase project → Authentication (templates, SMTP, redirect URLs). **EXTERNAL** | Supabase → user |
| **n8n workflow** "HireWise — Centralized Email & Candidate Automation" | All *application* e-mails + Google Sheets sync | `N8N_WEBHOOK_URL`, `N8N_WEBHOOK_SECRET`, `HIREWISE_CALLBACK_SECRET`; the workflow file in `n8n/workflows/` | HireWise → n8n (webhook); n8n → HireWise (5-minute dispatch) |
| **Gmail** (inside n8n) | Sends the e-mail from the Google account connected in n8n | n8n Google credential; `EMAIL_FROM_NAME`, `EMAIL_REPLY_TO` | n8n → recipient |
| **Google Sheets** (inside n8n) | Reporting copy: tabs **Candidates, Applications, Interviews, Hiring Records** | n8n Settings node / `GOOGLE_SHEETS_SPREADSHEET_ID` (used only by `npm run n8n:generate`) | n8n → Sheets |
| **Google Gemini** | AI parsing and screening (chapter 8) | `GEMINI_API_KEY`, `GEMINI_MODEL`, `GEMINI_TIMEOUT_MS` | HireWise → Gemini |
| **Supabase Storage** | Resume and avatar files (private buckets, 60-second signed URLs) | Migration 0003 | HireWise ⇄ Storage |
| **Google OAuth** | "Continue with Google" sign-in | Supabase → Auth providers. **EXTERNAL** | Browser ⇄ Google ⇄ Supabase |

> **Source of truth:** Supabase is always authoritative. Google Sheets is a **copy** for reporting, and HireWise never reads from it.

## 9.2 Which e-mails are sent, when, and to whom

All application e-mails are **AUTOMATIC**. A database trigger queues each one in the same transaction as the business change. No one sends them by hand; HR can only *retry* a failed one.

| Event (`email_event_type`) | Webhook type | Trigger (exact condition) | Recipient | Sent once per |
|---|---|---|---|---|
| `application_submitted` | same | First history row with `new_status = applied` | Candidate | application |
| `resume_processed` | same | Parsing reaches `review_required`/`completed`, **or** `failed` with `error_code = invalid_file` (AI outages are not e-mailed) | Candidate | resume + outcome (success / failed) |
| `screening_completed` | same | Screening reaches `completed` | **HR**: the user who ran it → else the application's assignee → else the job's creator (must be hr/admin) | screening + recipient |
| `application_shortlisted` | `candidate_shortlisted` | Status → `shortlisted` **from** `applied`/`screening`/`under_review`, changed by an HR user | Candidate | application (ever) |
| `application_rejected` | `candidate_rejected` | Status → `rejected`, changed by an HR user | Candidate | application (ever) |
| `candidate_selected` | same | Status → `selected`, changed by an HR user | Candidate | application (ever) |
| `interview_scheduled` | same | `schedule_interview()` | Candidate **and each assigned interviewer** who is `is_active` and has `email_notifications = true` | interview + recipient |
| `interview_rescheduled` | same | `update_interview()` when time, type, link, location or panel changed | Same as above (**0011:** newly added interviewers get an "assigned" version) | interview-event + recipient |

**No e-mail is sent for:** moves to `screening`/`under_review`; interview **cancellation**, **completion** or **decision** events (`on_hold`/`next_round`); feedback submission; job changes; user-management actions.

### How the interviewer's address is chosen

The trigger `trg_email_on_interview_event` (0007, redefined in 0011) joins `interview_assignments` to `interviewers` and uses **`interviewers.email`** of each active, notifications-on interviewer on that interview. There is no fallback to an HR address. The address HR typed in **Interviews → Interviewers** is the address that receives the e-mail.

Each e-mail is HTML rendered by `lib/notifications/templates.ts`. Interviewer e-mails include an **Open interview** button that links to `/interviewer/interviews/<id>`, built from `HIREWISE_APP_URL`. HR notes are never included.

## 9.3 Delivery pipeline

```mermaid
sequenceDiagram
  autonumber
  participant B as Business change
  participant O as email_outbox
  participant D as Dispatcher (Next.js)
  participant N as n8n (Sheets + Gmail)
  B->>O: trigger queues row (same transaction)
  Note over D: after the response, or every 5 min
  D->>O: claim due rows (lease + token)
  D->>N: POST event + secret header
  N->>N: validate, drop repeats
  N->>N: upsert Sheets rows
  N->>N: send Gmail message
  N-->>D: result: email sent/failed, sheets synced/failed
  D->>O: record result + email_logs row
```

**Delivery rules:**

- **Test mode** (`EMAIL_DELIVERY_MODE` ≠ `live`, which is the default) redirects **every** e-mail to `EMAIL_TEST_RECIPIENT` with a `[TEST]` subject. If that variable is empty, nothing is sent.
- **Only `live` mode** e-mails real candidates, interviewers and HR.
- **Retries:** temporary failures are retried after 1, 5, 15 and 60 minutes, up to **5 attempts**, then the row is marked `failed`. Permanent failures (for example an invalid address) are marked `failed` at once.
- **Stale e-mails:** queued e-mails older than `EMAIL_MAX_AGE_HOURS` (default 72) are **skipped**, never sent late.
- **Duplicates:**
  - the outbox `dedupe_key` is unique, so the same event is never queued twice;
  - n8n drops repeated deliveries with the same `event_id:attempt_token`;
  - the Gmail node never retries on its own.
- **"Sent"** means Gmail accepted the message and returned a message id. **Bounces that arrive later are not tracked.** They appear only in the sending Gmail inbox.
- **A failed e-mail never undoes the business change.** Trigger errors are caught and logged as warnings.
- **Single-flight:** one dispatch runs at a time per server process, with a concurrency of 3 and a 60-second request timeout.

## 9.4 Monitoring and manual actions

**HR → Email & Activity Logs** (`/hr/logs`) shows:

- every outbox row: event, recipient, status, attempts, last error, Sheets status;
- any configuration problems (from `notificationConfigProblems()`);
- these buttons:

| Button | What it does |
|---|---|
| **Retry** | `email_retry()` re-queues a failed or skipped e-mail |
| **Resync records** | Re-sends the Sheets update only. No e-mail is sent. |

The activity tab (`/hr/logs/activity`) shows the HR activity feed from `hr_activity_log` and `audit_logs`.

## 9.5 Troubleshooting integrations

| Symptom | Likely cause | How to check | Fix |
|---|---|---|---|
| E-mails stay *Pending* | `N8N_WEBHOOK_URL` or `N8N_WEBHOOK_SECRET` missing; test mode with no test recipient; workflow not published | The warnings at the top of `/hr/logs` | Set the variables and restart; publish the workflow in n8n |
| Error `n8n: HTTP 404` | URL points to `/webhook-test/`, or the workflow is unpublished | n8n → Workflow | Use the production webhook URL; publish |
| Error `HTTP 403` from n8n | Secret mismatch | Compare `N8N_WEBHOOK_SECRET` with the n8n Header Auth credential | Make them identical |
| Retries never happen | n8n schedule path inactive, or `HIREWISE_CALLBACK_SECRET` mismatch (dispatch returns 401/503) | n8n Executions | Activate the workflow; align the Bearer credential |
| Sheets *Failed* | Wrong tab name, spreadsheet id or header row | `sheets_error` in `/hr/logs` | Fix the sheet, then click **Resync records** |
| Gmail auth error / `invalid_grant` | Google credential expired | n8n Executions | Reconnect the Google credential in n8n |
| Everyone receives mail at one address | `EMAIL_DELIVERY_MODE` is not `live`, so every e-mail goes to `EMAIL_TEST_RECIPIENT` | Server environment | Set `EMAIL_DELIVERY_MODE=live` and restart |
| Interviewer e-mail lands in the wrong inbox | The interviewer record's e-mail is wrong (for example an HR person's own address, or a demo `@example.com` address whose bounce returns to the sending Gmail inbox); or the deployed n8n Gmail node's **To** field was edited | Query `interviewers` and the latest `email_outbox.recipient_email`; open n8n → *Send e-mail (Gmail)* → **To** must be `{{ $('Event').first().json.email.to }}` | Correct the interviewer's e-mail in **Interviews → Interviewers**; restore the n8n mapping |
| Confirmation / invite e-mails do not arrive | Supabase Auth SMTP or limits | Supabase → Auth → Logs | Configure custom SMTP; check redirect URLs |
| AI calls fail | Key, model, quota | The error text in the UI, server logs `[ai:…]` | Check `GEMINI_API_KEY`; set `GEMINI_MODEL` to a supported model |

---

# 10. Dashboards and Reporting

**How fresh the numbers are:**

- Every dashboard is **rendered on the server for each request**, from live database data. Pages call `connection()`, so nothing is cached between requests.
- Numbers update when you **load or refresh the page**, or navigate to it again. There is **no real-time push**: Supabase Realtime is not used, so an open page does not change while you watch it.
- All HR dashboards are HR-only (`requireHrPage()`). Their data is read with the service-role client after that check.

## 10.1 HR Dashboard (`/hr/dashboard`)

Data comes from `getHomeStats()` in `lib/queries/hr-overview.ts` and `listUpcomingInterviews()`.

| Widget | Meaning | Calculation |
|---|---|---|
| **Active jobs** | Jobs open for applications | `count(jobs where status = 'published')` |
| **Total applicants** | **People** who applied | Number of distinct `candidate_id` in `applications` (one person applying to three jobs counts once) |
| **Upcoming interviews** | Booked and not yet over | `count(interviews where status = 'scheduled' and ends_at >= now)` |
| **Selected candidates** | Applications in the final positive stage | `count(applications where status = 'selected')`. The hint text "Offered the job" is only a label; offers are not tracked. |
| **How hiring works** | Static 6-step guide with links | none |
| **Upcoming interviews list** | Next scheduled interviews | `interviews_overview`, upcoming |

> `hr_dashboard_summary()` (SQL), `getDashboardSummary()` and `listRecentApplications()` in `lib/queries/dashboard.ts` exist but are **not used by any page** (left over from an earlier dashboard design). `getInterviewStats()` (`interview_dashboard_summary`) is also defined but has no caller.

## 10.2 Reports & Analytics (`/hr/reports`)

Data comes from `loadRawData()` and the calculations in `lib/analytics/queries.ts`.

**Filters:**

- **Period:** 7 days, 30 days (default), 90 days, all time, or a custom from–to range.
- **Job:** one job, or all jobs.

**Metric cards:**

| Metric | Calculation | Period-sensitive? |
|---|---|---|
| Total jobs | Jobs that are not archived | No ("now") |
| Active jobs | `published` | No |
| Closed jobs | `closed` | No |
| Total applicants | Distinct candidates among applications **received in the period** | Yes |
| Applications received | Applications with `applied_at` in the period | Yes |
| Shortlisted / Rejected / Selected | Distinct applications **moved to** that stage during the period (from `application_status_history`) | Yes |
| Upcoming interviews | Scheduled and not yet ended | No |
| Completed interviews | Completed in the period | Yes |
| Selection rate | Selected ÷ applications received, within the period's cohort | Yes |

**Charts and tables:**

| Element | Meaning |
|---|---|
| **Hiring funnel** | Stages: received → review (reached Screening/Under review or further) → shortlisted (reached Shortlisted, an interview, or was selected) → interview (had an interview scheduled) → selected (currently selected). Also shows the number rejected. Calculated from each application's history, so an application that skipped a stage is still counted as having passed it. |
| **Applications over time** | Received applications bucketed by day, week or month, depending on period length |
| **Hiring by job** | For each job: applications, shortlisted, interviewed, selected, rejected, selection rate, average AI score |
| **Interview outcomes** | Interviews in the period: scheduled, completed, cancelled, rescheduled at least once, and interviewed-then-selected / rejected / awaiting decision |
| **HR activity** | Count of HR actions in the period |

### Reading the metrics

| Pattern | What it suggests |
|---|---|
| Large drop between *received* and *review* | Applications are not being processed. Check the *Applied* column of the pipeline. |
| Many shortlisted, few interviews | Shortlisted candidates are waiting to be scheduled. |
| High *rescheduled* count | Planning problems with the interview panel. |
| Many "interviewed, awaiting decision" | Decisions are overdue. Check **Hiring Decisions**. |
| Low average AI score for a job | The job's requirements may be unrealistic, or it attracts the wrong applicants. Review the required skills and weights. |

## 10.3 Downloadable reports (`/hr/reports/downloads`)

`GET /api/reports/:report?format=csv|pdf&period=…&job=…&status=…`

- Every download is recorded in `audit_logs`.
- PDFs are produced by HireWise's own writer (`lib/reports/pdf.ts`).

| Report key | Title | Contents |
|---|---|---|
| `summary` | Recruitment Summary Report | Headline numbers, the funnel, interview outcomes |
| `jobs` | Job Performance Report | For each job: department, status, applications, shortlisted, interviewed, selected, rejected, selection rate, average AI score |
| `applications` | Candidate & Application Report | Every application: candidate, e-mail, job, applied date, status, AI score |
| `funnel` | Hiring Funnel Report | Stage counts with % of received and % of the previous stage |
| `interviews` | Interview Report | Candidate, job, round, date/time, status, rescheduled, interviewers, feedback count |
| `decisions` | Hiring Decisions Report | Selected/rejected in the period: candidate, e-mail, job, decision, date, decided by, current status |

> **Data-protection note:** the *applications* and *decisions* reports contain candidate names and e-mail addresses. Handle the files as personal data.

## 10.4 Other dashboards

| Page | Widgets | Source |
|---|---|---|
| **AI Screening** (`/hr/screening`) | Total screenings (+ candidates screened), Completed, Pending, Failed; screening history table with filters | `ai_screening_summary()`, `resume_screenings` |
| **Candidates** (`/hr/candidates`) | Applicants tab (one row per application) and All profiles tab; candidate counters | `pipeline_applications`, `candidates_overview`, `candidate_stats()` |
| **Interviews** (`/hr/interviews`) | Tabs (upcoming / past / cancelled …), filters by job and interviewer | `interviews_overview` |
| **Hiring Decisions** (`/hr/decisions`) | Applications grouped by decision state (latest 50 per group) | `pipeline_applications` |
| **Email & Activity Logs** (`/hr/logs`) | Outbox counts by status, the event list, Sheets status | `email_outbox_summary()`, `email_outbox` |
| **Candidate dashboard** (`/portal/dashboard`) | Profile completion; counts of roles, education, skills, projects, certifications; resume status; recent profile updates; quick actions | own data through RLS |
| **Interviewer list** (`/interviewer/interviews`) | Assigned interviews, whether feedback has been submitted, recent feedback | `my_assigned_interviews` |

> **UI inconsistency:** the candidate dashboard's quick actions show **Browse jobs**, **Track my applications** and **View interviews** as disabled ("Coming in a later phase"), although those pages exist and work from the portal menu.

---

# 11. Running the Project

## 11.1 Prerequisites

| Requirement | Version / note |
|---|---|
| Node.js | **≥ 20.9.0** (required by Next.js 16.4.6). Tested with Node 24. |
| npm | Comes with Node. The repository has a `package-lock.json`. |
| Supabase project | A hosted Supabase project, or a local Supabase stack. You need the project URL, the anon key and the service-role key. |
| Google AI Studio key | For Gemini (optional: without it, AI features show "not configured"). |
| n8n | For e-mail and Sheets (optional: without it, e-mails stay queued). Import `n8n/workflows/hirewise-centralized-automation.json`. |
| Git | To clone the repository. |

## 11.2 Scripts (from `package.json`)

| Command | What it runs | Purpose |
|---|---|---|
| `npm run dev` | `next dev` | Development server on http://localhost:3000 (Turbopack) |
| `npm run build` | `next build` | Production build (type-checks as part of the build) |
| `npm run start` | `next start` | Serve the production build |
| `npm run lint` | `eslint` | Lint the code |
| `npm run setup:hr-admin` | `node --env-file=.env.local scripts/setup-hr-admin.mjs` | Create or update the first HR/admin login |
| `npm run email:preview` | `node … scripts/render-email-previews.mjs` | Render every e-mail template to HTML for review |
| `npm run n8n:generate` | `node --env-file-if-exists=.env.local n8n/generate-workflows.mjs` | Regenerate the n8n workflow JSON |

> **Gotcha: which env file?** `setup:hr-admin` explicitly loads **`.env.local`**. Next.js itself loads `.env`, `.env.local` and the others automatically. If your variables are only in `.env`, `npm run setup:hr-admin` fails with "Missing … in .env.local". Fix: put the variables in `.env.local`, which is the documented location (`.env.example` says *"Copy this file to .env.local"*).

There is **no `test` script** and the repository contains no automated test suite.

## 11.3 Step-by-step local setup

1. **Clone and install**

   ```bash
   git clone <your-repository-url> HireWise
   cd HireWise
   npm install
   ```

2. **Create the environment file**

   ```bash
   cp .env.example .env.local
   ```

   Then fill in the variables described in 11.4.

3. **Create the database schema.** In the Supabase dashboard, open **SQL Editor** and run each migration file **in order**: `0001` → `0011`.
   - Each file is written to be run once, and is safe to re-run.
   - **Do not run 0001 after 0002 on an existing database.** The comment in 0001 explains why.
   - **0011 must be restored** before you run it. The repository copy is broken (see 1.1).
   - Migration 0003 creates the storage buckets `candidate-resumes` and `candidate-avatars`.

4. **Configure Supabase Auth** (Dashboard → Authentication):
   - Site URL = your app URL.
   - Redirect URLs include `http://localhost:3000/auth/callback` (and your production URL).
   - Decide whether e-mail confirmation is required. The app supports both.
   - Optional: enable the Google provider.
   - Optional: configure custom SMTP for reliable confirmation and invite e-mails.

5. **Create the first HR account**

   ```bash
   npm run setup:hr-admin
   ```

   This uses `HR_ADMIN_EMAIL`, `HR_ADMIN_PASSWORD`, and optionally `HR_ADMIN_NAME` and `HR_ADMIN_ROLE`. The script prints a verification result and never prints the password.

6. **Start the app**

   ```bash
   npm run dev
   ```

   Open http://localhost:3000 and sign in at `/hr-sign-in`.

7. **Optional: n8n e-mail.** Follow `n8n/README.md`: create the Google Sheet with the four tabs from `n8n/sheets-template/`, connect the Google credentials, import the workflow, set the two Header Auth credentials, and publish. Start with `EMAIL_DELIVERY_MODE=test`.

8. **Production build**

   ```bash
   npm run build
   npm run start
   ```

## 11.4 Environment variables

Use placeholders like the ones below. **Never commit real values.** `.gitignore` excludes `.env*` except `.env.example`.

| Variable | Required? | Exposed to browser? | Purpose |
|---|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | **Yes** | yes (public) | Supabase project URL |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | **Yes** | yes (public; RLS protects data) | Anonymous/public API key |
| `SUPABASE_SERVICE_ROLE_KEY` | **Yes** | **NO, server-only** | Full database access, bypasses RLS. Used by the server after it has checked the user. |
| `GEMINI_API_KEY` | for AI | no | Google Gemini key |
| `GEMINI_MODEL` | optional | no | Model id (default `gemini-3.5-flash`) |
| `GEMINI_TIMEOUT_MS` | optional | no | AI request timeout (default 90000) |
| `N8N_WEBHOOK_URL` | for e-mail | no | The n8n workflow's **production** webhook URL |
| `N8N_WEBHOOK_SECRET` | for e-mail | no | Sent as `X-HireWise-Secret`; must match the n8n Header Auth credential |
| `HIREWISE_CALLBACK_SECRET` | for retries | no | n8n uses it to call `POST /api/n8n/dispatch` (Bearer) |
| `HIREWISE_APP_URL` | recommended | no | Public URL used for links inside e-mails (default `http://localhost:3000`) |
| `EMAIL_FROM_NAME` | optional | no | Sender display name (default "HireWise") |
| `EMAIL_REPLY_TO` | optional | no | Reply-To address |
| `EMAIL_DELIVERY_MODE` | **important** | no | `test` (default: all mail goes to the test recipient) or `live` |
| `EMAIL_TEST_RECIPIENT` | in test mode | no | The inbox that receives every e-mail in test mode |
| `EMAIL_MAX_AGE_HOURS` | optional | no | Skip e-mails queued longer ago than this (default 72) |
| `GOOGLE_SHEETS_SPREADSHEET_ID` | optional | no | Used only by `npm run n8n:generate` |
| `NEXT_PUBLIC_HIREWISE_TIMEZONE` | optional | yes | IANA zone for the calendar, "today" and form defaults (default UTC) |
| `HR_ADMIN_EMAIL`, `HR_ADMIN_PASSWORD` | setup script only | no | First HR login (never read by the app) |
| `HR_ADMIN_NAME`, `HR_ADMIN_ROLE` | optional | no | Display name; `admin` (default) or `hr` |

**Example `.env.local` (placeholders only)**

```bash
NEXT_PUBLIC_SUPABASE_URL=https://<project-ref>.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=<anon-key>
SUPABASE_SERVICE_ROLE_KEY=<service-role-key>
GEMINI_API_KEY=<gemini-key>
N8N_WEBHOOK_URL=https://<your-n8n-host>/webhook/hirewise/events
N8N_WEBHOOK_SECRET=<random-64-hex>
HIREWISE_CALLBACK_SECRET=<another-random-64-hex>
HIREWISE_APP_URL=http://localhost:3000
EMAIL_DELIVERY_MODE=test
EMAIL_TEST_RECIPIENT=<your-test-inbox>
NEXT_PUBLIC_HIREWISE_TIMEZONE=Asia/Karachi
HR_ADMIN_EMAIL=<first-hr-email>
HR_ADMIN_PASSWORD=<strong-password>
```

Generate the secrets with `openssl rand -hex 32`.

## 11.5 Deployment

**No deployment configuration exists in the repository.** There is no `vercel.json`, Dockerfile or CI workflow; `.gitignore` only mentions `.vercel`.

*General recommendation:* any Node.js host that runs `npm run build && npm run start` works, for example Vercel. To deploy:

1. Set all server environment variables in the host. **Never put the service-role key in a `NEXT_PUBLIC_` variable.**
2. Set `HIREWISE_APP_URL` to the public URL.
3. Add `<public-url>/auth/callback` to the Supabase redirect URLs.
4. Make sure n8n can reach `<public-url>/api/n8n/dispatch`.
5. Switch `EMAIL_DELIVERY_MODE=live` only after testing.

The dispatcher uses Next.js `after()`. On serverless hosts, e-mails that are not sent immediately are picked up by the 5-minute n8n schedule.

## 11.6 Common setup errors

| Error | Cause | Solution |
|---|---|---|
| `Missing environment variable NEXT_PUBLIC_SUPABASE_URL…` | Env file missing, or the server was not restarted | Create `.env.local`; restart `npm run dev` |
| "A required table is missing. Apply the migrations…" (500) | Migrations not run | Run the migrations in order |
| "The database denied access. Apply migration 0002…" (500, Postgres `42501`) | Grants missing (newer Supabase projects do not auto-grant) | Run 0002 (it adds the grants), then the later migrations |
| `setup:hr-admin`: "Missing HR_ADMIN_EMAIL in .env.local" | Variables are only in `.env` | Move them to `.env.local` |
| Signed in but sent back to `/hr-sign-in?error=forbidden` | The account's `profiles.role` is not `hr`/`admin` | Run the setup script for that e-mail, or grant HR access from another HR account |
| Pages look unstyled | Tailwind is wired only through the **Turbopack** CSS rule in `next.config.ts` | Use the default `next dev` / `next build` (Turbopack); do not force webpack |
| Interviewer pages fail with missing functions or columns | 0011 not applied | Restore and run 0011 |
| Confirmation link says "expired" | Link already used or old; or the redirect URL is not allowed | Resend from `/auth/confirm`; add the callback URL in Supabase |

---

# 12. Troubleshooting Guide

Solutions are based on how the code behaves. Anything marked *General recommendation* is outside the application.

**Where to look first:**

| Source | What it shows |
|---|---|
| The error text shown in the UI | Comes from the server and is safe to read; usually it states the rule that was broken |
| The **server console** (terminal running `npm run dev`, or the host's logs) | Lines tagged `[context]`, for example `[ai:parse]`, `[notifications]`, `[users:role]` |
| **HR → Email & Activity Logs** | E-mail and Sheets problems |
| **Supabase dashboard** | Auth logs, table data, SQL editor |

| Problem | Possible cause | How to identify it | How to debug | Recommended solution |
|---|---|---|---|---|
| **Login fails: "Incorrect email or password."** | Wrong password, or the account does not exist (deliberately the same message) | 401 from `/api/auth/sign-in` | Supabase → Authentication → Users: does the user exist? | Reset via the Supabase dashboard (*general recommendation*; no in-app reset); for the HR admin, re-run `setup:hr-admin` |
| **Login: "Please confirm your email address first"** | E-mail not confirmed | 403 | User row has no confirmation timestamp | Use the resend option on `/auth/confirm`, or confirm the user in the Supabase dashboard |
| **Login: "This account has been deactivated"** | Banned through User Management | 423 | `/hr/users` shows *Deactivated* | Another HR user reactivates the account |
| **Signed in but bounced from `/hr`** | Role is not `hr`/`admin` | Redirect to `/hr-sign-in?error=forbidden` | `select role from profiles where email = …` | Grant HR access (User Management) or run the setup script |
| **Interviewer: "not registered as an interviewer"** | No interviewer record with this exact e-mail; record inactive; e-mail unconfirmed; or the account already has a candidate profile | Message on `/interviewer` | Compare `interviewers.email` with the login e-mail (lower-case) | HR adds or fixes the interviewer record or (re)sends the invite; use a separate work e-mail instead of a candidate account |
| **Unauthorised access (403) on an action** | Wrong role, cross-site request, or a database rule (`HR403`) | JSON `error` text | Check the role; open the page from the same site | Use an HR account; do not call privileged APIs from other origins |
| **API 409/422 errors** | Business rules (wrong stage, duplicate, missing reason) | Read the message: it states the rule | none | Follow the rule (for example complete the interview before deciding) |
| **API 500 "Unexpected database error"** | Unhandled Postgres error | Server log `[context]` line with the code | Look up the Postgres code | Fix the data or migration; `42501` → grants; `42P01` → migrations |
| **Supabase connection failure** | Wrong URL/keys; project paused; network | Every page errors; server log shows fetch errors | Check the `.env.local` values (without printing them) and Supabase status | Correct the variables and restart; resume the paused project |
| **RLS permission errors / empty data for a candidate** | Profile not linked (`user_id` null), or the policy blocks it | Candidate sees "We couldn't open your profile" (`HR409`/`HR403`) | Check `candidates.user_id` and `profiles.role` | Confirm the e-mail (linking requires it); HR fixes the e-mail mismatch |
| **Resume upload fails** | Not PDF/DOCX, > 5 MB, content does not match the extension, storage bucket missing | 422 message; 500 for storage | Check that buckets exist (Supabase → Storage) | Upload a valid file; run migration 0003 |
| **Resume parsing fails** | AI not configured, rate limit, timeout, unreadable file | Parsing row `failed` with `error_code` | Candidate page shows the error; server log `[ai:parse]` | Set the key; wait and retry; ask the candidate for a text-based PDF/DOCX |
| **Screening refused** | Resume not parsed, extraction rejected, weights ≠ 100, too little evidence | 422 message | Candidate page → parsing status | Parse/approve first; fix the job weights |
| **AI API failures** | Invalid key (401/403), retired model (400/404), quota (429), outage (5xx) | The UI message maps the cause | Server log `[ai:…] attempt n/3 failed: <code>` | Fix the key; set `GEMINI_MODEL` to a current model; wait |
| **E-mail delivery failures** | See 9.5 | `/hr/logs` status and error | n8n Executions | See 9.5, then **Retry** |
| **Incorrect candidate status** | Manual drag to the wrong column; interview stages set by hand; reopened application | Application history (`/hr/applications/[id]`) shows who changed what and when | `application_status_history` | Move it to the correct stage (override + note if it was closed). Avoid dragging into interview columns. |
| **Application stuck in `interview_scheduled`** | Interview passed but was never marked completed | The **Interviews** page shows scheduled interviews that have already ended | none | **Mark as completed** (or cancel), which syncs the status |
| **Missing dashboard data** | Section error box; migrations missing; numbers are period-filtered | "… could not be loaded" boxes | Server log | Run migrations; check the period/job filter on Reports; refresh the page (no live updates) |
| **Build fails** | Type errors, lint errors, missing env at runtime | `npm run build` output | Run `npx tsc --noEmit` and `npm run lint` | Fix the reported file. Env vars are read lazily, so a build without `.env.local` should still compile. |
| **Deployment: links in e-mails point to localhost** | `HIREWISE_APP_URL` not set | Inspect a received e-mail | none | Set it to the public URL |
| **Deployment: Google/e-mail sign-in returns an error** | Callback URL not allowed in Supabase | `/auth/confirm?status=invalid` or `oauth_failed` | Supabase Auth logs | Add `<url>/auth/callback` to the redirect URLs |

---

# 13. Security and Data Protection

## 13.1 What is in place

| Area | Implementation | Evidence |
|---|---|---|
| **Authentication** | Supabase Auth (bcrypt-hashed passwords, e-mail confirmation, OAuth). Server code always uses `auth.getUser()`, which verifies the token with the Auth server. Sign-in errors do not reveal whether an account exists. | `lib/auth.ts`, `app/api/auth/sign-in/route.ts` |
| **Sessions** | Supabase cookies managed by `@supabase/ssr`, refreshed by `proxy.ts`; banned users are signed out on their next request | `proxy.ts` |
| **Role-based access** | Role stored server-side in `profiles`. Users cannot edit their own role (only `full_name` is granted). Every HR API and page re-checks the role. | migration 0002, `lib/hr-auth.ts` |
| **RLS** | Enabled on every application table. Candidates are confined to their own rows; interviewers to their assignments; HR uses `is_hr()`. Browser roles have **no write access** to `applications`, status history, interviews, decisions or e-mail tables; those writes happen only inside stored procedures or through the service role. | migrations 0002–0011 |
| **API authorisation** | `requireHrApi`, `selfScope`, `requireInterviewerApi`. The candidate id always comes from the session. Interviewer access to a candidate's resume requires a row in `my_assigned_interviews`. | `lib/**` |
| **Defence in depth** | Stored procedures re-check the actor (`HR403`). Immutability triggers on history, decisions, logs and audit. Applications cannot be deleted. | SQL |
| **CSRF** | SameSite session cookies; `sameOriginOr403()` on user management, settings, interviewers, feedback, password and autofill; `/api/auth/session` is same-origin only | `lib/request-guard.ts` |
| **Secrets** | Read only on the server (`server-only` import guard). The service-role, Gemini and n8n secrets have no `NEXT_PUBLIC_` prefix. The n8n callback secret is compared in constant time. Provider error messages are scrubbed of tokens before they are stored. | `lib/env.ts`, `lib/notifications/*` |
| **Files** | Private buckets. Paths start with `<candidate_id>/`, enforced by a check constraint and storage policies. Uploads are checked by extension, declared MIME type, size **and magic bytes**. Downloads use **60-second** signed URLs. | `lib/candidates/storage.ts`, migration 0003 |
| **Candidate-visible data minimisation** | Candidates never see AI scores, HR notes, rejection details, interviewer names or other candidates. The candidate views expose only safe columns. | `my_applications`, `my_interviews` |
| **Interviewer data minimisation** | No HR notes, no AI screening, only assigned interviews | `my_assigned_interviews` |
| **AI safety** | Resume text is wrapped as untrusted; prompts ignore embedded instructions; the screening prompt receives **no name or contact data**; a fairness rule is in the prompt; the score is deterministic code; temperature 0 | `lib/ai/prompts.ts`, `resume-screening.ts` |
| **Audit** | `audit_logs` (jobs, users, settings, report downloads), status and interview histories, `email_logs` | migrations 0005–0009 |
| **E-mail safety** | Test mode is the default; the n8n validator rejects header injection; an e-mail failure never alters data | `lib/notifications/*`, n8n workflow |

## 13.2 Security gaps and risks found during the audit

| # | Finding | Severity | Detail / recommendation |
|---|---|---|---|
| 1 | **Migration 0011 is missing from the repository** | High (operational) | The file holds only `chc`. A fresh environment cannot be rebuilt correctly, and 0011's least-privilege change (removing browser writes on `interviewers`) cannot be audited from the repository. Restore the file from the recovered copy and confirm whether it is applied in production. |
| 2 | **All HR users are full administrators** | Medium | Any `hr` user can grant HR access, deactivate accounts, change settings and download reports with personal data. `admin` gives nothing extra. *Recommendation:* introduce a separate admin capability if more than a few people will have HR access. |
| 3 | **No in-app password reset; no MFA** | Medium | Recovery depends on dashboard access. Supabase MFA is not used. |
| 4 | **Manual stage moves can bypass interview logic** | Medium (data integrity) | See 4.4. HR can set `interview_scheduled`/`selected` without interviews. |
| 5 | **Same-origin check not applied to all HR mutation APIs** | Low | Jobs, pipeline, interviews, AI, notifications and reports rely on SameSite cookies only. Adding `sameOriginOr403()` would be consistent. |
| 6 | **No application-level rate limiting** (except AI autofill, 6/day) | Low–Medium | Sign-in and sign-up rely on Supabase's built-in limits. HR can trigger unlimited Gemini calls (cost risk). |
| 7 | **No candidate data deletion or retention policy** | Medium (privacy/compliance) | Applications and histories are undeletable by design. A candidate with applications cannot be deleted, only set inactive. There is no "delete my account/data" flow, so right-to-erasure requests need manual SQL. |
| 8 | **Personal data leaves Supabase** | Info | Google Sheets receives candidate names, e-mails and statuses; Gmail and n8n process e-mail content; Gemini receives the resume content (the screening prompt carries no identity data, but parsing does). Make sure your privacy notice and the Google/n8n account access reflect this. |
| 9 | **The `.env` file holds live secrets on disk** | Info | It is git-ignored (`.env*`), which is correct. Keep it out of shared folders and backups. `HR_ADMIN_PASSWORD` is stored in plain text there; remove it after setup. |
| 10 | **Legacy objects** | Low | Bucket `resumes`, table `interviewer_availability`, `applications.ai_*` columns, `candidates_anonymized_view`, and the unused `lib/queries/screening.ts` add surface area without purpose. |
| 11 | **Bounces are not tracked** | Low | "Sent" only means Gmail accepted the message. Wrong interviewer or candidate addresses fail silently, and the bounce goes to the sending inbox. |
| 12 | **No automated tests** | Medium (quality) | Regressions in RLS or the procedures would go unnoticed. *Recommendation:* add database tests for the RLS policies and stored procedures. |

## 13.3 Handling rules for operators

- Never share the **service-role key**. It bypasses every RLS rule.
- Keep `EMAIL_DELIVERY_MODE=test` in non-production environments.
- Use **work e-mail addresses** for interviewers. A candidate account cannot be turned into an interviewer.
- Downloaded reports (`applications`, `decisions`) contain personal data. Store them securely and delete them when no longer needed.
- Deactivate accounts of people who leave. Remove HR access from users who no longer need it.

---

# 14. Implemented vs Pending Features

## 14.1 Feature audit

| Feature | Status | Evidence / file location | Explanation |
|---|---|---|---|
| Candidate sign-up / sign-in (e-mail + password) | Implemented | `app/api/auth/*`, `components/portal/auth-forms.tsx` | With e-mail confirmation support |
| Google sign-in | Implemented | `app/api/auth/oauth/google/route.ts` | Requires the Google provider to be enabled in Supabase (EXTERNAL) |
| Role-specific sign-in pages and redirects | Implemented | `app/hr-sign-in`, `app/interviewer-sign-in`, `lib/auth-redirect.ts` | |
| Password reset (HR / candidate) | Not Implemented | none | No forgot-password flow |
| Interviewer set/change password | Implemented | `app/api/interviewer/password/route.ts` | Signed-in interviewers only |
| Interviewer invitation e-mails | Partially Implemented | `lib/interviews/accounts.ts`, `app/api/interviewers/[id]/invite` | Code present; depends on `link_interviewer_account()` from **0011, missing in the repository** |
| User management (rename, HR access, deactivate) | Implemented | `lib/users.ts`, `/hr/users` | Protects self and the last active HR account |
| Separate admin role / permissions | Not Implemented | `user_role` has `admin`, but it is treated as `hr` | No admin-only features |
| Department management UI | Not Implemented | Seeded in 0001; policy exists | SQL editor only |
| Job CRUD, lifecycle, screening weights | Implemented | `lib/mutations/jobs.ts`, migration 0002 | |
| Public job listing and job detail | Implemented | `app/portal/jobs/*` | Only `published` + `public` jobs |
| Internal (non-public) job applications | Not Implemented | `submit_application` requires `public` | Internal jobs cannot receive applications |
| Candidate profile and sections | Implemented | `lib/candidates/*`, `app/portal/profile` | |
| Resume upload (PDF/DOCX, versions, primary) | Implemented | `lib/candidates/mutations.ts`, migration 0003 | Magic-byte check, 5 MB |
| Apply to job | Implemented | `submit_application()`, `/api/me/applications` | One application per job |
| HR applying on behalf of a candidate | Not Implemented | none | HR can create profiles but not applications |
| AI resume parsing + HR review | Implemented | `lib/ai/resume-parser.ts`, `components/ai/parsing-review.tsx` | Manual trigger |
| Candidate AI autofill | Implemented | `lib/ai/autofill.ts` | 6 runs / 24 h |
| AI screening with deterministic scoring | Implemented | `lib/ai/resume-screening.ts`, `lib/ai/scoring.ts` | Manual trigger, immutable history |
| Automatic parsing or screening on upload/apply | Not Implemented | No callers outside the HR/candidate buttons | |
| Bulk screening of all applicants | Not Implemented | none | |
| OCR for scanned resumes | Needs Verification | `resume-content.ts` sends the PDF to Gemini | Depends on Gemini |
| 8-stage pipeline board (drag and drop) | Implemented | `components/pipeline/pipeline-board.tsx`, `change_application_status()` | |
| Guard against manual moves into interview stages | Not Implemented | `change_application_status()` | See 4.4 |
| Rejection with category and reason; reopen with override | Implemented | migration 0005 | |
| Application notes and assignee | Implemented | migration 0005 | Own-note editing only |
| Interview scheduling, conflicts, rescheduling, cancel, complete | Implemented | migration 0006, `lib/interviews/*` | |
| Interview calendar | Implemented | `/hr/interviews/calendar` | |
| Interviewer workspace and feedback | Implemented | `app/interviewer/*`, `submit_interview_feedback()` | |
| Feedback revision history | Partially Implemented | `interview_feedback_revisions` | Defined only in the **missing 0011** |
| Interview decisions (next round / selected / rejected / on hold) | Implemented | `record_interview_decision()` | |
| Offer management / onboarding / vacancy auto-close | Not Implemented | none | `selected` is terminal |
| Candidate view of applications and interviews | Implemented | `my_applications`, `my_interviews`, `/portal/*` | |
| E-mail notifications (8 events) via n8n + Gmail | Implemented | migrations 0007/0008, `lib/notifications/*`, `n8n/` | Requires n8n setup (EXTERNAL) |
| Cancellation / decision-on-hold e-mails | Not Implemented | `trg_email_on_interview_event` handles scheduled/rescheduled only | |
| Interview reminder e-mails | Not Implemented | none | |
| Google Sheets sync | Implemented | n8n workflow, migration 0008 | Copy only |
| E-mail retry, resync and logs | Implemented | `/hr/logs`, `email_retry()` | |
| Bounce tracking | Not Implemented | n8n README "Reliability rules" | |
| HR dashboard | Implemented | `app/hr/dashboard/page.tsx` | 4 counters + upcoming interviews |
| Reports & analytics, CSV/PDF downloads | Implemented | `lib/analytics/*`, `lib/reports/*` | Audited downloads |
| Audit and activity logs | Implemented | migration 0009, `lib/audit.ts` | |
| System settings | Implemented | `app_settings`, `/hr/settings` | 3 settings |
| Candidate dashboard quick actions | Partially Implemented | `app/portal/dashboard/page.tsx` | 3 actions wrongly shown as "Coming in a later phase" |
| Real-time updates | Not Implemented | none | Refresh the page |
| Automated tests | Not Implemented | No test files; no `test` script | |
| Deployment configuration / CI | Not Implemented | none | |
| Data deletion / retention (privacy) | Not Implemented | Applications undeletable | |
| Live database state matches the migrations | Needs Verification | n/a | Especially whether 0011 is applied |
| Deployed n8n workflow matches the repository file | Needs Verification | `n8n/workflows/…json` | The cloud copy cannot be inspected from the repository |

## 14.2 Technical debt, bugs and incomplete workflows

| Item | Type | Location |
|---|---|---|
| `0011_interviewer_accounts.sql` overwritten | Bug (critical, repository) | `supabase/migrations/` |
| `setup:hr-admin` reads `.env.local`, but the project may only have `.env` | Configuration trap | `package.json` |
| Manual moves into `interview_*` or `selected` without interviews | Data-integrity gap | `change_application_status()`, pipeline board |
| Second rejection, shortlist or selection after a reopen sends no e-mail (dedupe is "once ever") | By design, but surprising | `trg_email_on_status_change` |
| Cancelled interviews notify nobody | Incomplete workflow | `trg_email_on_interview_event` |
| Job stays `published` after its deadline (applications are refused, but the status does not change) | Incomplete workflow | `trg_guard_open_job`, job lifecycle |
| `vacancies` is not enforced | Incomplete | `jobs` |
| Unused code: `lib/queries/screening.ts` (legacy `resumes` bucket), `getDashboardSummary()`, `listRecentApplications()`, `getInterviewStats()`, SQL `hr_dashboard_summary()` | Dead code | `lib/queries/*`, `lib/interviews/queries.ts` |
| Legacy schema: `interviewer_availability`, `applications.ai_*`/`resume_path`, `candidates_anonymized_view`, bucket `resumes`, enum value `phone` | Technical debt | migrations 0001/0005 |
| `README.md` is the default create-next-app text | Documentation debt | `README.md` |
| Candidate dashboard quick actions disabled | UI bug | `app/portal/dashboard/page.tsx` |
| No tests, no CI | Quality risk | n/a |

---

# 15. Quick Reference

## 15.1 HireWise on one page

- **What it is:** a recruitment system that covers the path from job → application → AI-assisted review → interviews → decision, for one organisation.
- **Built with:** Next.js 16 (frontend and backend in one app), Supabase (PostgreSQL, Auth, Storage, RLS), Google Gemini (AI), n8n + Gmail + Google Sheets (e-mail and reporting copy).
- **Three workspaces:** HR `/hr`, Interviewer `/interviewer`, Candidate `/portal`.
- **Four roles:** `admin` (= HR), `hr`, `interviewer`, `candidate`.
- **Eight stages:** `applied` → `screening` → `under_review` → `shortlisted` → `interview_scheduled` → `interview_completed` → `selected` / `rejected`.
- **AI is advisory and manual.** HR clicks Parse and Screen. Scores come from fixed code rules. People make every decision.
- **E-mails are automatic.** They are queued by database triggers, sent through n8n, de-duplicated and retried. Test mode is the default.
- **Records are permanent.** Applications, histories, decisions and logs cannot be deleted.
- **Not included:** offers/onboarding, password reset, cancellation e-mails, automated tests, deployment configuration.

## 15.2 Roles and access

| | Candidate | Interviewer | HR / admin |
|---|---|---|---|
| Workspace | `/portal` | `/interviewer` | `/hr` |
| Gets the role by | Signing up (default) | HR adds an interviewer record with their e-mail (+ invite) | Setup script, or HR grants it |
| Sees | Own profile, applications, interviews | Only assigned interviews + candidate profile/resume | Everything |
| Can change | Own profile and resumes; apply | Own feedback | Jobs, candidates, stages, interviews, decisions, users, settings |
| Never sees | AI scores, HR notes, other candidates | HR notes, AI screening, unassigned interviews | none |

## 15.3 Pipeline

| Stage | How you get there | E-mail |
|---|---|---|
| `applied` | Candidate applies | Candidate: confirmation |
| `screening` / `under_review` | HR moves it | none |
| `shortlisted` | HR moves it (or the last interview is cancelled) | Candidate (first forward move only) |
| `interview_scheduled` | HR schedules an interview | Candidate + interviewers |
| `interview_completed` | HR marks the last interview completed | none |
| `selected` | HR decision | Candidate |
| `rejected` | HR, any stage (category + reason) | Candidate |

## 15.4 Daily checklist

1. Dashboard
2. Email & Activity Logs: no failures
3. New `applied` applications: read, parse, screen
4. Shortlist or reject (with reasons)
5. Schedule interviews
6. Mark finished interviews as completed
7. Chase missing feedback
8. Record decisions
9. Close filled or expired jobs

## 15.5 Important API endpoints

| Endpoint | Use |
|---|---|
| `POST /api/auth/sign-in` / `sign-up` / `sign-out` | Authentication |
| `POST /api/me/applications` | Candidate applies |
| `POST /api/me/resumes` | Upload a resume |
| `POST /api/jobs`, `POST /api/jobs/:id/status` | Create a job; publish/close |
| `POST /api/ai/parse`, `POST /api/ai/parsing/:id/review` | Parse and review |
| `POST /api/pipeline/applications/:id/screen` | AI screening |
| `POST /api/pipeline/applications/:id/status` | Change stage |
| `POST /api/interviews`, `PATCH /api/interviews/:id` | Schedule / reschedule |
| `POST /api/interviews/:id/complete` / `cancel` / `decision` | Interview outcomes |
| `PUT /api/interviewer/interviews/:id/feedback` | Interviewer feedback |
| `POST /api/notifications/:id/retry` | Retry an e-mail |
| `POST /api/n8n/dispatch` | n8n retry trigger (Bearer secret) |
| `GET /api/reports/:report?format=csv\|pdf` | Reports |

## 15.6 Important tables

| Table | Holds |
|---|---|
| `profiles` | Account role |
| `jobs` | Openings and screening weights |
| `candidates` (+ 5 section tables) | Candidate profiles |
| `candidate_resumes` | Resume files (metadata) |
| `applications` | One row per candidate per job, with the current stage |
| `application_status_history` | Every stage change (permanent) |
| `resume_parsing_results` / `resume_screenings` | AI outputs |
| `interviews`, `interview_assignments`, `interview_feedback`, `interview_decisions` | Interview process |
| `interviewers` | Interviewer directory and login link |
| `email_outbox`, `email_logs` | E-mail queue and delivery attempts |
| `audit_logs`, `app_settings` | Administration |

## 15.7 Environment variables checklist

- [ ] `NEXT_PUBLIC_SUPABASE_URL`
- [ ] `NEXT_PUBLIC_SUPABASE_ANON_KEY`
- [ ] `SUPABASE_SERVICE_ROLE_KEY` (server only)
- [ ] `GEMINI_API_KEY` (and optionally `GEMINI_MODEL`, `GEMINI_TIMEOUT_MS`)
- [ ] `N8N_WEBHOOK_URL`, `N8N_WEBHOOK_SECRET`, `HIREWISE_CALLBACK_SECRET`
- [ ] `HIREWISE_APP_URL`
- [ ] `EMAIL_DELIVERY_MODE` (`test`/`live`), `EMAIL_TEST_RECIPIENT`
- [ ] Optional: `EMAIL_FROM_NAME`, `EMAIL_REPLY_TO`, `EMAIL_MAX_AGE_HOURS`, `NEXT_PUBLIC_HIREWISE_TIMEZONE`, `GOOGLE_SHEETS_SPREADSHEET_ID`
- [ ] Setup only: `HR_ADMIN_EMAIL`, `HR_ADMIN_PASSWORD`, `HR_ADMIN_NAME`, `HR_ADMIN_ROLE` (in `.env.local`)

## 15.8 Common errors and solutions

| Error | Solution |
|---|---|
| "A required table is missing" | Run the migrations in order |
| "The database denied access" | Run 0002 (grants) |
| Bounced to `/hr-sign-in?error=forbidden` | The account needs the `hr`/`admin` role |
| "AI is not configured" | Set `GEMINI_API_KEY` and restart |
| "hasn't been parsed yet" | Parse (and approve) the resume first |
| "weights add up to X%" | Edit the job so the weights total 100 |
| "Only shortlisted applications… can be scheduled" | Shortlist first |
| "Mark the interview as completed before recording a decision" | Complete it first |
| E-mails pending | Check the `/hr/logs` warnings; n8n variables; workflow published |
| All e-mails go to one inbox | Test mode is on: set `EMAIL_DELIVERY_MODE=live` |
| "not registered as an interviewer" | HR adds or fixes the interviewer e-mail / invites them |

## 15.9 Glossary

| Term | Plain-English meaning |
|---|---|
| **App Router** | The Next.js way of organising pages and APIs as folders under `app/` |
| **API route** | A server URL that the browser calls to read or change data |
| **Proxy (middleware)** | Code that runs before every page/API request to check sign-in and role |
| **Supabase** | A hosted service providing a PostgreSQL database, sign-in, and file storage |
| **RLS (Row Level Security)** | Database rules that decide which rows each user may see or change |
| **Service-role key** | A master database key that ignores RLS; kept only on the server |
| **Anon key** | The public key the browser may use; RLS limits what it can do |
| **Stored procedure / RPC** | A function inside the database that performs a business action safely in one step |
| **Trigger** | Database code that runs automatically when a row changes |
| **Transaction** | A group of changes that all succeed or all fail together |
| **Migration** | A SQL file that creates or changes database structure, run in order |
| **Enum** | A fixed list of allowed values, such as the eight application stages |
| **Outbox** | A table of e-mails waiting to be sent, so that no e-mail is lost or duplicated |
| **Webhook** | A URL another system calls to deliver an event (here, HireWise → n8n) |
| **n8n** | An automation tool that runs workflows; here it sends Gmail and updates Sheets |
| **Parsing** | Turning a resume file into structured data (name, skills, jobs…) |
| **Screening** | Comparing the parsed resume with a job to produce evidence and a score |
| **Evidence coverage** | How much of the job's weighted criteria could actually be assessed |
| **Signed URL** | A temporary link to a private file (60 seconds here) |
| **Dedupe key** | A unique label that stops the same event being queued twice |
| **Ban (Supabase)** | How HireWise deactivates an account without deleting it |

## 15.10 Questions a project owner should be able to answer

1. Which four roles exist, and why do `admin` and `hr` behave the same? *(3.1)*
2. Which three layers stop a candidate from opening HR data? *(3.2)*
3. Does the AI ever reject a candidate? *(No: 4.1, 8.5)*
4. How is the match score calculated, and what makes a "strong match"? *(8.5)*
5. What must happen before a screening can run? *(4.3, stage 5)*
6. Which actions send e-mails, and to whom? *(9.2)*
7. Why might an e-mail not arrive, and where do you check? *(9.4, 9.5)*
8. How does an interviewer get access, and why can't a candidate account be used? *(3.4)*
9. What happens to the application status when an interview is cancelled or completed? *(4.3, stage 8)*
10. Why can't applications be deleted, and how do you remove a candidate? *(4.5, 13.2)*
11. Which features are not implemented (offers, password reset, cancellation e-mails, tests)? *(14.1)*
12. What is wrong with migration 0011, and why does it matter? *(1.1, 13.2)*
13. Which environment variables are secret, and which are public? *(11.4)*
14. How do you switch from test e-mails to real e-mails safely? *(9.3, 11.4)*
15. What personal data leaves Supabase, and to which services? *(13.2)*
