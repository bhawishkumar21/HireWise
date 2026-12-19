# 11. Running the Project

## 11.1 Prerequisites

| Requirement | Version / note |
|---|---|
| Node.js | **≥ 20.9.0** (required by Next.js 16.4.6). Tested with Node 24. |
| npm | Comes with Node. The repository has a `package-lock.json`. |
| Supabase project | A hosted Supabase project, or a local Supabase stack. You need the project URL, the anon key and the service-role key. |
| Google AI Studio key | For Gemini (optional: without it, AI features show "not configured"). |
| n8n | For e-mail and Sheets (optional: without it, e-mails stay queued). Import `n8n/workflows/hirewise-centralized-automation.json`. |
| Git | To clone the repository. |

## 11.2 Scripts (from `package.json`)

| Command | What it runs | Purpose |
|---|---|---|
| `npm run dev` | `next dev` | Development server on http://localhost:3000 (Turbopack) |
| `npm run build` | `next build` | Production build (type-checks as part of the build) |
| `npm run start` | `next start` | Serve the production build |
| `npm run lint` | `eslint` | Lint the code |
| `npm run setup:hr-admin` | `node --env-file=.env.local scripts/setup-hr-admin.mjs` | Create or update the first HR/admin login |
| `npm run email:preview` | `node … scripts/render-email-previews.mjs` | Render every e-mail template to HTML for review |
| `npm run n8n:generate` | `node --env-file-if-exists=.env.local n8n/generate-workflows.mjs` | Regenerate the n8n workflow JSON |

> **Gotcha: which env file?** `setup:hr-admin` explicitly loads **`.env.local`**. Next.js itself loads `.env`, `.env.local` and the others automatically. If your variables are only in `.env`, `npm run setup:hr-admin` fails with "Missing … in .env.local". Fix: put the variables in `.env.local`, which is the documented location (`.env.example` says *"Copy this file to .env.local"*).

There is **no `test` script** and the repository contains no automated test suite.

## 11.3 Step-by-step local setup

1. **Clone and install**

   ```bash
   git clone <your-repository-url> HireWise
   cd HireWise
   npm install
   ```

2. **Create the environment file**

   ```bash
   cp .env.example .env.local
   ```

   Then fill in the variables described in 11.4.

3. **Create the database schema.** In the Supabase dashboard, open **SQL Editor** and run each migration file **in order**: `0001` → `0011`.
   - Each file is written to be run once, and is safe to re-run.
   - **Do not run 0001 after 0002 on an existing database.** The comment in 0001 explains why.
   - **0011 must be restored** before you run it. The repository copy is broken (see 1.1).
   - Migration 0003 creates the storage buckets `candidate-resumes` and `candidate-avatars`.

4. **Configure Supabase Auth** (Dashboard → Authentication):
   - Site URL = your app URL.
   - Redirect URLs include `http://localhost:3000/auth/callback` (and your production URL).
   - Decide whether e-mail confirmation is required. The app supports both.
   - Optional: enable the Google provider.
   - Optional: configure custom SMTP for reliable confirmation and invite e-mails.

5. **Create the first HR account**

   ```bash
   npm run setup:hr-admin
   ```

   This uses `HR_ADMIN_EMAIL`, `HR_ADMIN_PASSWORD`, and optionally `HR_ADMIN_NAME` and `HR_ADMIN_ROLE`. The script prints a verification result and never prints the password.

6. **Start the app**

   ```bash
   npm run dev
   ```

   Open http://localhost:3000 and sign in at `/hr-sign-in`.

7. **Optional: n8n e-mail.** Follow `n8n/README.md`: create the Google Sheet with the four tabs from `n8n/sheets-template/`, connect the Google credentials, import the workflow, set the two Header Auth credentials, and publish. Start with `EMAIL_DELIVERY_MODE=test`.

8. **Production build**

   ```bash
   npm run build
   npm run start
   ```

## 11.4 Environment variables

Use placeholders like the ones below. **Never commit real values.** `.gitignore` excludes `.env*` except `.env.example`.

| Variable | Required? | Exposed to browser? | Purpose |
|---|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | **Yes** | yes (public) | Supabase project URL |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | **Yes** | yes (public; RLS protects data) | Anonymous/public API key |
| `SUPABASE_SERVICE_ROLE_KEY` | **Yes** | **NO, server-only** | Full database access, bypasses RLS. Used by the server after it has checked the user. |
| `GEMINI_API_KEY` | for AI | no | Google Gemini key |
| `GEMINI_MODEL` | optional | no | Model id (default `gemini-3.5-flash`) |
| `GEMINI_TIMEOUT_MS` | optional | no | AI request timeout (default 90000) |
| `N8N_WEBHOOK_URL` | for e-mail | no | The n8n workflow's **production** webhook URL |
| `N8N_WEBHOOK_SECRET` | for e-mail | no | Sent as `X-HireWise-Secret`; must match the n8n Header Auth credential |
| `HIREWISE_CALLBACK_SECRET` | for retries | no | n8n uses it to call `POST /api/n8n/dispatch` (Bearer) |
| `HIREWISE_APP_URL` | recommended | no | Public URL used for links inside e-mails (default `http://localhost:3000`) |
| `EMAIL_FROM_NAME` | optional | no | Sender display name (default "HireWise") |
| `EMAIL_REPLY_TO` | optional | no | Reply-To address |
| `EMAIL_DELIVERY_MODE` | **important** | no | `test` (default: all mail goes to the test recipient) or `live` |
| `EMAIL_TEST_RECIPIENT` | in test mode | no | The inbox that receives every e-mail in test mode |
| `EMAIL_MAX_AGE_HOURS` | optional | no | Skip e-mails queued longer ago than this (default 72) |
| `GOOGLE_SHEETS_SPREADSHEET_ID` | optional | no | Used only by `npm run n8n:generate` |
| `NEXT_PUBLIC_HIREWISE_TIMEZONE` | optional | yes | IANA zone for the calendar, "today" and form defaults (default UTC) |
| `HR_ADMIN_EMAIL`, `HR_ADMIN_PASSWORD` | setup script only | no | First HR login (never read by the app) |
| `HR_ADMIN_NAME`, `HR_ADMIN_ROLE` | optional | no | Display name; `admin` (default) or `hr` |

**Example `.env.local` (placeholders only)**

```bash
NEXT_PUBLIC_SUPABASE_URL=https://<project-ref>.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=<anon-key>
SUPABASE_SERVICE_ROLE_KEY=<service-role-key>
GEMINI_API_KEY=<gemini-key>
N8N_WEBHOOK_URL=https://<your-n8n-host>/webhook/hirewise/events
N8N_WEBHOOK_SECRET=<random-64-hex>
HIREWISE_CALLBACK_SECRET=<another-random-64-hex>
HIREWISE_APP_URL=http://localhost:3000
EMAIL_DELIVERY_MODE=test
EMAIL_TEST_RECIPIENT=<your-test-inbox>
NEXT_PUBLIC_HIREWISE_TIMEZONE=Asia/Karachi
HR_ADMIN_EMAIL=<first-hr-email>
HR_ADMIN_PASSWORD=<strong-password>
```

Generate the secrets with `openssl rand -hex 32`.

## 11.5 Deployment

**No deployment configuration exists in the repository.** There is no `vercel.json`, Dockerfile or CI workflow; `.gitignore` only mentions `.vercel`.

*General recommendation:* any Node.js host that runs `npm run build && npm run start` works, for example Vercel. To deploy:

1. Set all server environment variables in the host. **Never put the service-role key in a `NEXT_PUBLIC_` variable.**
2. Set `HIREWISE_APP_URL` to the public URL.
3. Add `<public-url>/auth/callback` to the Supabase redirect URLs.
4. Make sure n8n can reach `<public-url>/api/n8n/dispatch`.
5. Switch `EMAIL_DELIVERY_MODE=live` only after testing.

The dispatcher uses Next.js `after()`. On serverless hosts, e-mails that are not sent immediately are picked up by the 5-minute n8n schedule.

## 11.6 Common setup errors

| Error | Cause | Solution |
|---|---|---|
| `Missing environment variable NEXT_PUBLIC_SUPABASE_URL…` | Env file missing, or the server was not restarted | Create `.env.local`; restart `npm run dev` |
| "A required table is missing. Apply the migrations…" (500) | Migrations not run | Run the migrations in order |
| "The database denied access. Apply migration 0002…" (500, Postgres `42501`) | Grants missing (newer Supabase projects do not auto-grant) | Run 0002 (it adds the grants), then the later migrations |
| `setup:hr-admin`: "Missing HR_ADMIN_EMAIL in .env.local" | Variables are only in `.env` | Move them to `.env.local` |
| Signed in but sent back to `/hr-sign-in?error=forbidden` | The account's `profiles.role` is not `hr`/`admin` | Run the setup script for that e-mail, or grant HR access from another HR account |
| Pages look unstyled | Tailwind is wired only through the **Turbopack** CSS rule in `next.config.ts` | Use the default `next dev` / `next build` (Turbopack); do not force webpack |
| Interviewer pages fail with missing functions or columns | 0011 not applied | Restore and run 0011 |
| Confirmation link says "expired" | Link already used or old; or the redirect URL is not allowed | Resend from `/auth/confirm`; add the callback URL in Supabase |
