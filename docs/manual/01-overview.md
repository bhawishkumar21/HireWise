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
