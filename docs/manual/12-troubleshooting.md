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
