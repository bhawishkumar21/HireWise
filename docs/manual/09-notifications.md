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
