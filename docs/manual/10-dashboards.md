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
