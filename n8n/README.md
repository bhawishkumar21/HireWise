# HireWise — Centralized Email & Candidate Automation (n8n)

One n8n workflow with one webhook for every HireWise event. It sends e-mail through **Gmail** and keeps a reporting copy in **Google Sheets**.
**Supabase stays the source of truth.**

```
HireWise action (apply, stage change, interview, screening…)
  │  same DB transaction → email_outbox row (unique key: no duplicate events)
  ▼  Next.js server: POST N8N_WEBHOOK_URL  (header X-HireWise-Secret)
┌─ n8n: HireWise — Centralized Email & Candidate Automation ──────────────────────┐
│ Webhook → Validate → Skip repeated deliveries → Settings → Switch(event_type)   │
│   → Map: <event>  (which sheet rows change)                                     │
│   → Upsert Candidates / Applications / Interviews / Hiring Records  (Sheets)    │
│   → Send e-mail (Gmail) → Build result → Respond { email, sheets }              │
│ Every 5 minutes → POST /api/n8n/dispatch   (retries)                            │
└─────────────────────────────────────────────────────────────────────────────────┘
  ▼  HireWise records the e-mail result and the Sheets result separately (email_logs)
```

**Files**
- `workflows/hirewise-centralized-automation.json`: the workflow, ready to import.
- `sheets-template/*.csv`: the header rows for the four tabs.
- `credentials.example.json`: the two Header Auth credentials, with placeholders.
- `generate-workflows.mjs`: regenerates the JSON (`npm run n8n:generate`).

Tested on **n8n 2.29.10** and valid for n8n ≥ 1.80. The nodes used are webhook 2, code 2, if 2, switch 3.2, removeDuplicates 2, googleSheets 4.5, gmail 2.1, respondToWebhook 1.1, scheduleTrigger 1.2 and httpRequest 4.2.

### Why there's no Gemini node
HireWise already parses resumes and screens them with Gemini (Phases 4 and 5), and the workflow receives that stored score. A Gemini node in n8n would either repeat that analysis or rewrite e-mails that are already templated, escaped and reviewed. Neither adds value, and both would add cost and a new failure point. So the workflow has no Gemini node.

### What happened to the "ninth workflow"
The earlier version had a 9th workflow, **Outbox Dispatcher**. It wasn't a notification: it was a timer asking HireWise every few minutes to send retries. It now lives inside this workflow as the **schedule path** ("Every 5 minutes"). The workflow still has only one webhook, and no new event was invented.

---

## 1. Database
In the Supabase SQL Editor, run `supabase/migrations/0008_phase7_single_workflow.sql` (after 0007; it's safe to re-run).

## 2. Google Sheets: create the spreadsheet
1. In Google Sheets, create a spreadsheet named **HireWise Recruitment Records**.
2. Create the four tabs with these **exact** names: `Candidates`, `Applications`, `Interviews`, `Hiring Records`.
3. Add the header row to each tab. Easiest: on each tab, choose **File → Import → Upload**, pick `sheets-template/<Tab>.csv`, and choose "Replace current sheet". Or paste the headers into row 1:

| Tab | Header row (row 1) | Key (one row per…) |
|---|---|---|
| Candidates | Candidate ID, Candidate Name, Email, Phone, Applied Job, Application Date, Resume File Reference, Resume Status, AI Resume Score, Screening Status, Application Status, Final Decision, Last Updated | Candidate ID |
| Applications | Application ID, Candidate ID, Candidate Name, Job Title, Application Date, AI Match Score, Application Status, Last Updated | Application ID |
| Interviews | Interview ID, Application ID, Candidate Name, Candidate Email, Job Title, Interview Round, Interview Date, Interview Time, Timezone, Interview Mode, Meeting Link / Location, Assigned Interviewer, Interview Status, Interview Result, Last Updated | Interview ID |
| Hiring Records | Application ID, Candidate ID, Candidate Name, Job Title, AI Match Score, Interview Status, Final Decision, Selection Date, Last Updated | Application ID |

4. Copy the **spreadsheet ID** from the URL: `https://docs.google.com/spreadsheets/d/`**`<ID>`**`/edit`.

**How rows are kept up to date**
- Every write is **Append or Update**, matched on the tab's key, which is a real HireWise ID. A new key adds a row; an existing key updates that row. A reschedule therefore updates the same Interview ID row and never duplicates it.
- Only non-empty values are sent, so a later event never blanks a cell that already has a value.
- Values are written as **RAW**. Nothing is evaluated as a formula, so a name such as `=HYPERLINK(...)` stays plain text.
- Formats:
  - Dates are `YYYY-MM-DD`.
  - "Last Updated" is `YYYY-MM-DD HH:mm` in `NEXT_PUBLIC_HIREWISE_TIMEZONE`.
  - Interview date and time are in the interview's own time zone, which has its own column.
- **Hiring Records** is keyed by Application ID rather than Candidate ID, because one candidate can apply for several jobs.
- **Never written to Sheets:** resume contents, AI analysis text, HR notes, interview feedback, rejection reasons. The resume appears only as its file name.

## 3. Google credentials in n8n (Gmail + Google Sheets)
Self-hosted n8n needs your own Google OAuth client. You do this once, and both credentials use it.

1. Go to <https://console.cloud.google.com> and create a project, for example "HireWise n8n".
2. Under **APIs & Services → Library**, enable the **Gmail API** and the **Google Sheets API**.
3. Under **OAuth consent screen**:
   - Choose External and fill in the app name.
   - Under **Test users**, add the Gmail account that will send the e-mails.
4. Under **Credentials → Create credentials → OAuth client ID**:
   - Choose **Web application**.
   - Add this **Authorized redirect URI**: `http://localhost:5678/rest/oauth2-credential/callback`. If your n8n runs elsewhere, copy the exact URL shown in the n8n credential dialog.
5. In n8n, open **Credentials → Add credential**:
   - **Gmail OAuth2 API**: name it **`HireWise Gmail`**, paste the Client ID and Secret, click **Sign in with Google**, and choose the sending account.
   - **Google Sheets OAuth2 API**: name it **`HireWise Google Sheets`**, use the same Client ID and Secret, and sign in with an account that can edit the spreadsheet.

E-mails are sent **from the connected Gmail account**. `EMAIL_FROM_NAME` sets the display name and `EMAIL_REPLY_TO` the reply address.

> While the consent screen stays in **Testing**, Google expires the refresh token after **7 days**. The Gmail and Sheets nodes then fail with an auth error. HireWise records these as temporary failures and retries them, but you have to re-connect the credentials. To avoid this, publish the consent screen to **In production** (the app can still be unverified for your own account).

## 4. Import the workflow
**Option A: the n8n UI**
1. Go to **Workflows → Import from File** and choose `workflows/hirewise-centralized-automation.json`.
2. Select credentials on the nodes that show a warning:
   - **HireWise events** (the webhook): a **Header Auth** credential. Name `X-HireWise-Secret`, Value = the `N8N_WEBHOOK_SECRET` from `.env.local`.
   - The four **Upsert …** nodes: **HireWise Google Sheets**.
   - **Send e-mail (Gmail)**: **HireWise Gmail**.
   - **Ask HireWise to send due events**: a **Header Auth** credential. Name `Authorization`, Value = `Bearer ` + `HIREWISE_CALLBACK_SECRET` from `.env.local`.
3. Open the **Settings** node and replace `REPLACE_WITH_SPREADSHEET_ID` with your spreadsheet ID. Or set `GOOGLE_SHEETS_SPREADSHEET_ID` in `.env.local` and run `npm run n8n:generate` before importing.
4. Is HireWise somewhere other than `http://localhost:3000`? Then edit the URL in **Ask HireWise to send due events**, or set `HIREWISE_APP_URL` and regenerate.
5. **Publish** (activate) the workflow.

**Option B: the CLI.** This keeps the fixed credential IDs:
```bash
# credentials.example.json → credentials.local.json (git-ignored), fill in both secrets
n8n import:credentials --input=n8n/credentials.local.json
n8n import:workflow --input=n8n/workflows/hirewise-centralized-automation.json
n8n publish:workflow --id=HwCentralAuto001     # then restart n8n
```
Gmail and Google Sheets need the browser sign-in, so create those two in the UI either way (step 3), then select them on the nodes.

## 5. HireWise settings (`.env.local`)
```env
N8N_WEBHOOK_URL=http://localhost:5678/webhook/hirewise/events   # Webhook node → Production URL
N8N_WEBHOOK_SECRET=<64 hex>          # = Header Auth value on the webhook
HIREWISE_CALLBACK_SECRET=<64 hex>    # = "Bearer <this>" on the schedule path
HIREWISE_APP_URL=http://localhost:3000
EMAIL_FROM_NAME=HireWise
EMAIL_REPLY_TO=
EMAIL_DELIVERY_MODE=test             # keep "test" until step 7
EMAIL_TEST_RECIPIENT=you@example.com # every e-mail goes here in test mode
```
Restart `npm run dev`. **HR → Notifications** lists anything still missing.

Use the **Production URL** (`/webhook/…`), not the test URL (`/webhook-test/…`). The production URL only works while the workflow is published.

## 6. The webhook contract
`POST N8N_WEBHOOK_URL`, with header `X-HireWise-Secret: <secret>` and this body:
```json
{
  "source": "hirewise",
  "event_id": "uuid", "attempt_token": "uuid", "attempt": 1, "sent_at": "ISO time (±10 min)",
  "event_type": "application_submitted | resume_processed | screening_completed | candidate_shortlisted | candidate_rejected | interview_scheduled | interview_rescheduled | candidate_selected",
  "test_mode": true, "recipient_role": "candidate | hr | interviewer",
  "deliver_email": true, "sync_records": true,
  "email": { "to": "…", "to_name": "…", "subject": "…", "html": "<rendered, escaped HTML>", "sender_name": "HireWise", "reply_to": null, "template": "…" },
  "record": {
    "candidate_id": "uuid", "candidate_name": "…", "candidate_email": "…", "candidate_phone": null,
    "application_id": "uuid", "job_title": "…", "department": "…", "application_date": "2026-12-01",
    "resume_file": "cv.pdf", "resume_status": null, "ai_score": 82.5, "screening_status": "Completed",
    "application_status": "Shortlisted", "final_decision": null, "selection_date": null,
    "interview": { "interview_id": "uuid", "round": "Round 1 · Technical Interview", "date": "2026-12-10", "time": "11:00–12:00", "timezone": "Asia/Karachi", "mode": "Online", "location_or_link": "https://…", "interviewers": "Bilal Ahmed", "status": "Scheduled" },
    "updated_at": "2026-12-02 10:15"
  }
}
```

**Responses**
- `200 { event_id, email: { status: sent|failed|skipped, message_id, error, permanent }, sheets: { status: synced|failed|skipped, error } }`
- `200 { duplicate: true }`: this event and attempt were already processed, so nothing was done.
- `400 { errors: [...] }`: the event is invalid; for example an unknown `event_type`, a missing field, a bad address, or a `sent_at` outside the 10-minute window.
- `403`: the secret is wrong or missing.
- `404`: the workflow isn't published.

**What each event does**

| `event_type` | E-mail to | Sheets rows written |
|---|---|---|
| application_submitted | candidate | Candidates, Applications |
| resume_processed | candidate | Candidates (Resume File Reference, Resume Status) |
| screening_completed | the HR user who ran it | Candidates and Applications (AI score), Hiring Records |
| candidate_shortlisted | candidate | Candidates, Applications |
| candidate_rejected | candidate (no reason) | Candidates, Applications, Hiring Records (Final Decision) |
| interview_scheduled | candidate + each assigned interviewer* | Interviews (new row), Applications, Candidates, Hiring Records |
| interview_rescheduled | candidate + each assigned interviewer* | Interviews (same row updated), Hiring Records |
| candidate_selected | candidate | Candidates, Applications, Hiring Records (Final Decision, Selection Date) |

\* Interviewers who have e-mails switched on. Each interviewer gets their own event with `sync_records: false`, so only the candidate's copy writes to Sheets and each business event writes once.

AI screening is advisory only. It updates scores and never changes an application status.

## 7. Test safely, then go live
1. **Test mode:** set `EMAIL_DELIVERY_MODE=test` and set `EMAIL_TEST_RECIPIENT` to your own inbox. Every e-mail then goes to that inbox with a `[TEST]` subject and a banner naming the real recipient. Sheets records are still written, so you can check them.
2. **Trigger each event in HireWise** and confirm both the e-mail and the sheet row:
   - apply for a job (as a candidate);
   - parse a resume, and parse an unreadable file;
   - run an AI screening;
   - shortlist, then reject;
   - schedule an interview, then reschedule it (the same Interviews row must update);
   - record the final selection.
3. **Check the records:**
   - HR → Notifications should show each event as Sent and its Sheets status as Synced.
   - In n8n, **Executions** lists failed runs. Successful runs aren't stored, because they contain e-mail content.
   - In Supabase, `email_logs` has one row per attempt, with the Gmail message ID and the Sheets outcome.
4. **Failure checks:**
   - **Wrong sheet name:** rename one tab, then trigger an event. You should see "Sheets: Failed" with the reason. Rename it back and click **Resync records**, which updates Sheets only and sends no e-mail.
   - **Gmail auth:** disconnect the Gmail credential. You should see Retry scheduled, then Failed after 5 attempts.
   - **Webhook secret:** call the webhook with a wrong secret; you should get 403.
5. **Go live:** set `EMAIL_DELIVERY_MODE=live` and restart HireWise. Events queued more than `EMAIL_MAX_AGE_HOURS` ago (default 72) are skipped, so an old test backlog never reaches real candidates.

## Reliability rules
- **No duplicate events:** each event has a unique key in `email_outbox`, so re-saving the same change queues nothing new.
- **No duplicate deliveries:** each attempt gets a new `attempt_token`. **Skip repeated deliveries** drops any `event_id + attempt_token` it has already seen, so a replayed or doubled request does nothing.
- **Retries:** temporary failures are retried after 1, 5, 15 and 60 minutes, up to 5 attempts, then marked Failed. Temporary means Gmail 429 or 5xx, auth errors, timeouts, or n8n being unreachable. Permanent failures are marked Failed immediately; for example "Invalid To header", or an event rejected by validation.
- **The Gmail node has no retry of its own**, so one attempt sends at most one e-mail. Sheets nodes retry 3 times, which is safe because upserts are idempotent.
- **Sent means Gmail accepted it:** an e-mail counts as Sent only when Gmail returned a message ID with the `SENT` label. Bounces that arrive later in the sending inbox aren't tracked.
- **Unknown outcomes:** if HireWise got no answer (for example the server stopped mid-request), the attempt becomes Failed with "outcome unknown". It's never re-sent automatically; check n8n Executions before you press **Retry**.
- **E-mail and Sheets are recorded separately.** A Sheets failure never fails the e-mail, and an e-mail failure never undoes the HireWise action.

## Node-by-node
1. **HireWise events:** a Webhook node (POST `/webhook/hirewise/events`, Header Auth) that answers via the Respond nodes.
2. **Validate event:** a Code node.
   - Checks that `source` is `hirewise`, the event type is one of the 8, and the UUIDs, attempt number and `sent_at` window are valid.
   - Requires `record` and `candidate_name`, and an interview ID on interview events.
   - When an e-mail is due, checks the recipient address and that the subject is a single line (no header injection).
3. **Valid?:** an If node. Invalid events go to **Reject (400)**.
4. **Skip repeated deliveries:** a Remove Duplicates node, "processed in previous executions", keyed on `event_id:attempt_token`. **New delivery?** checks for a match; repeats go to **Duplicate (200)**.
5. **Settings:** holds the spreadsheet ID.
6. **Route by event type:** a Switch node with eight named outputs.
7. **Map: <event>:** one Code node per event. It builds only the sheet rows that event changes, drops empty values, and never builds a row without a HireWise ID.
8. **Event:** a No-Op node where all branches meet.
9. **Sheet chain:** for each tab, **`<Tab> row?`** → **`<Tab> row`** → **Upsert `<Tab>`** (Append or Update by key, RAW, continue on error, 3 tries).
10. **Send e-mail?** → **Send e-mail (Gmail)**: HTML from HireWise, sender name, Reply-To, no n8n attribution, continue on error.
11. **Build result:** reads what the Sheets and Gmail nodes returned → **Respond with result**.
12. **Every 5 minutes** → **Ask HireWise to send due events** (POST `/api/n8n/dispatch`, Bearer credential).

## Troubleshooting
- **Events stay Pending:** check HR → Notifications for missing settings, and confirm the workflow is published.
- **`n8n: HTTP 404`:** the workflow isn't published, or `N8N_WEBHOOK_URL` points to `/webhook-test/`.
- **`HTTP 403`:** `N8N_WEBHOOK_SECRET` doesn't match the webhook's Header Auth value.
- **Sheets failed with "Unable to parse range" or "not found":** check that the tab names are exact and the Settings node has the right spreadsheet ID.
- **Sheets failed with "Could not find column":** the header row (row 1) is missing a key column.
- **Gmail or Sheets fail with "Client authentication failed" or `invalid_grant`:** re-connect the Google credential (see the 7-day note in step 3).
- **Daily limits:** a free Gmail account can send roughly 500 e-mails a day. Google Workspace allows more.
