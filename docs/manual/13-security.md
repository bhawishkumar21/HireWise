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
