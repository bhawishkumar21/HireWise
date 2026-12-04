import "server-only";
import { getSupabaseAdmin } from "@/lib/supabase/admin";
import type { ApplicationStatus } from "@/lib/types";
import { inPeriod, type Period } from "./period";

/*
 * Recruitment analytics computed from Supabase (no stored aggregates):
 *   - applications / applicants: applications received in the period
 *     (applicants = distinct candidates, applications = records);
 *   - shortlisted / selected / rejected: stage changes made in the period
 *     (application_status_history);
 *   - funnel: the applications received in the period, by the furthest
 *     stage each one has reached (status history + current status);
 *   - jobs and upcoming interviews: current counts.
 * Stage names and order are the pipeline's own (applications.status).
 */

export interface AppRow {
  application_id: string;
  candidate_id: string;
  candidate_name: string;
  candidate_email: string;
  job_id: string;
  job_title: string;
  department: string;
  status: ApplicationStatus;
  applied_at: string;
  updated_at: string;
  overall_match_score: number | null;
}

export interface HistoryRow {
  application_id: string;
  old_status: ApplicationStatus | null;
  new_status: ApplicationStatus;
  changed_at: string;
  changed_by: string;
  changed_by_id: string | null;
}

export interface InterviewRow {
  interview_id: string;
  application_id: string;
  round_name: string;
  status: "scheduled" | "completed" | "cancelled";
  starts_at: string;
  ends_at: string;
  timezone: string;
  completed_at: string | null;
  candidate_name: string;
  job_id: string;
  job_title: string;
  interviewer_names: string[] | null;
  feedback_count: number;
}

export interface JobRow {
  job_id: string;
  title: string;
  status: "draft" | "published" | "closed" | "archived";
  created_at: string;
  department: string;
}

export interface RawData {
  jobs: JobRow[];
  apps: AppRow[];
  history: HistoryRow[];
  interviews: InterviewRow[];
  rescheduledIds: Set<string>;
}

async function all<T>(label: string, q: PromiseLike<{ data: unknown; error: { message: string } | null }>): Promise<T[]> {
  const { data, error } = await q;
  if (error) throw new Error(`Failed to load ${label}: ${error.message}`);
  return (data ?? []) as T[];
}

/** Everything analytics and reports need, in five queries. */
export async function loadRawData(): Promise<RawData> {
  const db = getSupabaseAdmin();
  const [jobs, apps, history, interviews, moved] = await Promise.all([
    all<{ job_id: string; title: string; status: JobRow["status"]; created_at: string; department: { name: string } | null }>(
      "jobs",
      db.from("jobs").select("job_id, title, status, created_at, department:departments ( name )").order("title"),
    ),
    all<AppRow>(
      "applications",
      db.from("pipeline_applications").select("application_id, candidate_id, candidate_name, candidate_email, job_id, job_title, department, status, applied_at, updated_at, overall_match_score"),
    ),
    all<HistoryRow>("status history", db.from("application_status_history").select("application_id, old_status, new_status, changed_at, changed_by, changed_by_id").order("changed_at")),
    all<InterviewRow>(
      "interviews",
      db.from("interviews_overview").select("interview_id, application_id, round_name, status, starts_at, ends_at, timezone, candidate_name, job_id, job_title, interviewer_names, feedback_count"),
    ),
    all<{ interview_id: string }>("interview history", db.from("interview_history").select("interview_id").eq("action", "rescheduled")),
  ]);
  const completed = await all<{ interview_id: string; completed_at: string | null }>("interviews", db.from("interviews").select("interview_id, completed_at"));
  const doneAt = new Map(completed.map((c) => [c.interview_id, c.completed_at]));
  return {
    jobs: jobs.map((j) => ({ job_id: j.job_id, title: j.title, status: j.status, created_at: j.created_at, department: j.department?.name ?? "" })),
    apps: apps.map((a) => ({ ...a, overall_match_score: a.overall_match_score === null ? null : Number(a.overall_match_score) })),
    history,
    interviews: interviews.map((i) => ({ ...i, completed_at: doneAt.get(i.interview_id) ?? null })),
    rescheduledIds: new Set(moved.map((m) => m.interview_id)),
  };
}

/* ---------- Funnel ---------- */

const REVIEW: ApplicationStatus[] = ["screening", "under_review"];
const INTERVIEW: ApplicationStatus[] = ["interview_scheduled", "interview_completed"];

export const FUNNEL_STAGES = [
  { key: "received", label: "Applications received", hint: "Every application in the period" },
  { key: "review", label: "Under review", hint: "Reached Screening or Under HR review, or went further" },
  { key: "shortlisted", label: "Shortlisted", hint: "Reached Shortlisted, an interview, or was selected" },
  { key: "interview", label: "Interview", hint: "Had an interview scheduled" },
  { key: "selected", label: "Selected", hint: "Currently selected" },
] as const;
export type FunnelKey = (typeof FUNNEL_STAGES)[number]["key"];

export interface FunnelStage {
  key: FunnelKey;
  label: string;
  hint: string;
  count: number;
  /** Share of applications received; null when nothing was received. */
  ofReceived: number | null;
}

/** Statuses an application has ever had (history + current). */
function reachedStatuses(app: AppRow, historyByApp: Map<string, ApplicationStatus[]>): Set<ApplicationStatus> {
  return new Set([...(historyByApp.get(app.application_id) ?? []), app.status]);
}

export function historyIndex(history: HistoryRow[]): Map<string, ApplicationStatus[]> {
  const m = new Map<string, ApplicationStatus[]>();
  for (const h of history) {
    const list = m.get(h.application_id) ?? [];
    list.push(h.new_status);
    m.set(h.application_id, list);
  }
  return m;
}

export function stageFlags(app: AppRow, idx: Map<string, ApplicationStatus[]>) {
  const s = reachedStatuses(app, idx);
  const has = (list: ApplicationStatus[]) => list.some((x) => s.has(x));
  const interview = has(INTERVIEW);
  const selected = app.status === "selected";
  const shortlisted = s.has("shortlisted") || interview || s.has("selected");
  return {
    received: true,
    review: has(REVIEW) || shortlisted,
    shortlisted,
    interview,
    selected,
    rejected: app.status === "rejected",
  };
}

export function buildFunnel(cohort: AppRow[], idx: Map<string, ApplicationStatus[]>): { stages: FunnelStage[]; rejected: number } {
  const flags = cohort.map((a) => stageFlags(a, idx));
  const total = cohort.length;
  const stages = FUNNEL_STAGES.map((s) => {
    const count = flags.filter((f) => f[s.key]).length;
    return { ...s, count, ofReceived: total ? count / total : null };
  });
  return { stages, rejected: flags.filter((f) => f.rejected).length };
}

/* ---------- Metrics ---------- */

export interface Metrics {
  totalJobs: number;
  activeJobs: number;
  closedJobs: number;
  applicants: number;
  applications: number;
  shortlisted: number;
  rejected: number;
  selected: number;
  upcomingInterviews: number;
  completedInterviews: number;
  /** Selected ÷ applications received in the period; null with no applications. */
  selectionRate: number | null;
}

/** Distinct applications moved to `status` during the period. */
function movedTo(history: HistoryRow[], status: ApplicationStatus, p: Period, appIds: Set<string> | null): number {
  return new Set(history.filter((h) => h.new_status === status && inPeriod(h.changed_at, p) && (!appIds || appIds.has(h.application_id))).map((h) => h.application_id)).size;
}

export interface Filters {
  period: Period;
  job: string | null;
}

export function filterApps(raw: RawData, f: Filters): { cohort: AppRow[]; scoped: AppRow[] } {
  const scoped = f.job ? raw.apps.filter((a) => a.job_id === f.job) : raw.apps;
  return { scoped, cohort: scoped.filter((a) => inPeriod(a.applied_at, f.period)) };
}

export function computeMetrics(raw: RawData, f: Filters): Metrics {
  const { cohort, scoped } = filterApps(raw, f);
  const ids = f.job ? new Set(scoped.map((a) => a.application_id)) : null;
  const jobs = f.job ? raw.jobs.filter((j) => j.job_id === f.job) : raw.jobs;
  const ivs = f.job ? raw.interviews.filter((i) => i.job_id === f.job) : raw.interviews;
  const now = Date.now();
  const idx = historyIndex(raw.history);
  const selectedInCohort = cohort.filter((a) => stageFlags(a, idx).selected).length;
  return {
    totalJobs: jobs.filter((j) => j.status !== "archived").length,
    activeJobs: jobs.filter((j) => j.status === "published").length,
    closedJobs: jobs.filter((j) => j.status === "closed").length,
    applicants: new Set(cohort.map((a) => a.candidate_id)).size,
    applications: cohort.length,
    shortlisted: movedTo(raw.history, "shortlisted", f.period, ids),
    rejected: movedTo(raw.history, "rejected", f.period, ids),
    selected: movedTo(raw.history, "selected", f.period, ids),
    upcomingInterviews: ivs.filter((i) => i.status === "scheduled" && new Date(i.ends_at).getTime() >= now).length,
    completedInterviews: ivs.filter((i) => i.status === "completed" && inPeriod(i.completed_at ?? i.ends_at, f.period)).length,
    selectionRate: cohort.length ? selectedInCohort / cohort.length : null,
  };
}

/* ---------- Applications over time ---------- */

export interface Bucket {
  key: string; // YYYY-MM-DD (bucket start, UTC)
  label: string;
  count: number;
}

export function applicationsOverTime(cohort: AppRow[], p: Period): { unit: "day" | "week" | "month"; buckets: Bucket[] } {
  const now = p.to ?? new Date();
  const earliest = cohort.reduce((m, a) => Math.min(m, new Date(a.applied_at).getTime()), now.getTime());
  const start = p.from ?? new Date(earliest);
  const spanDays = Math.max(1, (now.getTime() - start.getTime()) / 864e5);
  const unit = spanDays <= 31 ? "day" : spanDays <= 120 ? "week" : "month";
  const floor = (d: Date) => {
    const x = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
    if (unit === "week") x.setUTCDate(x.getUTCDate() - ((x.getUTCDay() + 6) % 7)); // Monday
    if (unit === "month") x.setUTCDate(1);
    return x;
  };
  const step = (d: Date) => {
    const x = new Date(d);
    if (unit === "day") x.setUTCDate(x.getUTCDate() + 1);
    else if (unit === "week") x.setUTCDate(x.getUTCDate() + 7);
    else x.setUTCMonth(x.getUTCMonth() + 1);
    return x;
  };
  const fmt = new Intl.DateTimeFormat("en-GB", unit === "month" ? { month: "short", year: "numeric", timeZone: "UTC" } : { day: "numeric", month: "short", timeZone: "UTC" });
  const buckets: Bucket[] = [];
  for (let d = floor(start); d.getTime() <= now.getTime() && buckets.length < 400; d = step(d)) {
    buckets.push({ key: d.toISOString().slice(0, 10), label: (unit === "week" ? "Week of " : "") + fmt.format(d), count: 0 });
  }
  const pos = new Map(buckets.map((b, i) => [b.key, i]));
  for (const a of cohort) {
    const i = pos.get(floor(new Date(a.applied_at)).toISOString().slice(0, 10));
    if (i !== undefined) buckets[i].count++;
  }
  return { unit, buckets };
}

/* ---------- Per job ---------- */

export interface JobPerformance {
  job_id: string;
  title: string;
  department: string;
  status: JobRow["status"];
  applications: number;
  shortlisted: number;
  interviewed: number;
  selected: number;
  rejected: number;
  selectionRate: number | null;
  avgScore: number | null;
}

export function jobPerformance(raw: RawData, f: Filters): JobPerformance[] {
  const { cohort } = filterApps(raw, f);
  const idx = historyIndex(raw.history);
  const jobs = f.job ? raw.jobs.filter((j) => j.job_id === f.job) : raw.jobs.filter((j) => j.status !== "archived" || cohort.some((a) => a.job_id === j.job_id));
  return jobs
    .map((j) => {
      const apps = cohort.filter((a) => a.job_id === j.job_id);
      const flags = apps.map((a) => stageFlags(a, idx));
      const scores = apps.map((a) => a.overall_match_score).filter((s): s is number => s !== null);
      const selected = flags.filter((x) => x.selected).length;
      return {
        job_id: j.job_id,
        title: j.title,
        department: j.department,
        status: j.status,
        applications: apps.length,
        shortlisted: flags.filter((x) => x.shortlisted).length,
        interviewed: flags.filter((x) => x.interview).length,
        selected,
        rejected: flags.filter((x) => x.rejected).length,
        selectionRate: apps.length ? selected / apps.length : null,
        avgScore: scores.length ? scores.reduce((s, x) => s + x, 0) / scores.length : null,
      };
    })
    .sort((a, b) => b.applications - a.applications || a.title.localeCompare(b.title));
}

/* ---------- Interview outcomes ---------- */

export interface InterviewOutcomes {
  scheduled: number; // in the period, by interview date
  completed: number;
  cancelled: number;
  rescheduled: number;
  /** Of the applications that had an interview in the period: what happened next. */
  afterInterview: { selected: number; rejected: number; awaiting: number };
}

export function interviewOutcomes(raw: RawData, f: Filters): InterviewOutcomes {
  const ivs = raw.interviews.filter((i) => (!f.job || i.job_id === f.job) && inPeriod(i.starts_at, f.period));
  const appStatus = new Map(raw.apps.map((a) => [a.application_id, a.status]));
  const apps = new Set(ivs.filter((i) => i.status !== "cancelled").map((i) => i.application_id));
  const statuses = [...apps].map((id) => appStatus.get(id));
  return {
    scheduled: ivs.length,
    completed: ivs.filter((i) => i.status === "completed").length,
    cancelled: ivs.filter((i) => i.status === "cancelled").length,
    rescheduled: ivs.filter((i) => raw.rescheduledIds.has(i.interview_id)).length,
    afterInterview: {
      selected: statuses.filter((s) => s === "selected").length,
      rejected: statuses.filter((s) => s === "rejected").length,
      awaiting: statuses.filter((s) => s !== "selected" && s !== "rejected").length,
    },
  };
}

/** HR stage changes in the period (excludes candidates' own submissions). */
export function hrActivityCount(raw: RawData, f: Filters): number {
  const ids = f.job ? new Set(raw.apps.filter((a) => a.job_id === f.job).map((a) => a.application_id)) : null;
  return raw.history.filter((h) => h.old_status !== null && inPeriod(h.changed_at, f.period) && (!ids || ids.has(h.application_id))).length;
}
