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
