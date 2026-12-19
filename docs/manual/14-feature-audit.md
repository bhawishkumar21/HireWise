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
