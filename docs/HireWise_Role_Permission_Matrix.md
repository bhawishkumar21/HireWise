<!-- Generated from docs/manual/03-roles-access.md by docs/tools/build-manual.mjs — edit the source chapter. -->

> HireWise Role & Permission Matrix — extracted from the Complete Project Manual (audit date 19 December 2026). Section numbers match the manual.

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
