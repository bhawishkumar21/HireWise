<!-- Generated from docs/manual/05-operations.md by docs/tools/build-manual.mjs — edit the source chapter. -->

> HireWise Operational Guide & Checklists — extracted from the Complete Project Manual (audit date 19 December 2026). Section numbers match the manual.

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
