import "server-only";
import { getCandidateProfile } from "@/lib/candidates/queries";
import { AVATAR_BUCKET } from "@/lib/candidates/storage";
import type { CandidateProfile, ResumeItem } from "@/lib/candidates/types";
import { isUuid, oneOf, pageNumber, param, sanitizeSearch, type SearchParamsRecord } from "@/lib/list-params";
import { getJob } from "@/lib/queries/jobs";
import { getSupabaseAdmin } from "@/lib/supabase/admin";
import type { ApplicationStatus, Job, Paginated } from "@/lib/types";
import {
  INTERVIEW_STATUSES,
  INTERVIEW_TYPES,
  SCHEDULABLE_STATUSES,
  type HistoryAction,
  type InterviewDecision,
  type InterviewStatus,
  type Recommendation,
  type StoredInterviewType,
} from "./constants";
import { getAccountStates } from "./accounts";
import type { AccountState } from "./constants";
import { addDays, addMonths, dayStartUtc, isDateKey, startOfMonth, startOfWeek, todayKey } from "./time";

/* ---------- Types ---------- */

export interface InterviewListItem {
  interview_id: string;
  application_id: string;
  round_number: number;
  round_name: string;
  interview_type: StoredInterviewType;
  starts_at: string;
  ends_at: string;
  timezone: string;
  meeting_link: string | null;
  location: string | null;
  status: InterviewStatus;
  candidate_id: string;
  candidate_name: string;
  candidate_email: string;
  avatarUrl: string | null;
  job_id: string;
  job_title: string;
  department: string;
  application_status: ApplicationStatus;
  interviewer_ids: string[];
  interviewer_names: string[];
  assigned_count: number;
  feedback_count: number;
}

export interface InterviewStats {
  total: number;
  upcoming: number;
  today: number;
  completed: number;
  cancelled: number;
  pending_feedback: number;
  awaiting_completion: number;
}

export interface ActivityItem {
  history_id: number;
  interview_id: string;
  action: HistoryAction;
  reason: string | null;
  performed_by_name: string;
  created_at: string;
  round_name: string;
  candidate_name: string;
  job_title: string;
}

export interface InterviewerOption {
  interviewer_id: string;
  full_name: string;
  email: string;
  designation: string;
  department: string | null;
  /** Has a linked login, so the assignment shows up in their workspace. */
  has_account?: boolean;
}

export interface InterviewerRow extends InterviewerOption {
  department_id: number | null;
  is_active: boolean;
  email_notifications: boolean;
  has_account: boolean;
  created_at: string;
  total_assigned: number;
  upcoming: number;
  completed: number;
  feedback_submitted: number;
  /** 0011 columns (null / 0 before that migration). */
  invited_at: string | null;
  invite_count: number;
  account_state: AccountState;
  last_sign_in_at: string | null;
}

export interface SchedulableApplication {
  application_id: string;
  candidate_id: string;
  candidate_name: string;
  candidate_email: string;
  job_id: string;
  job_title: string;
  department: string;
  status: ApplicationStatus;
}

const LIST_COLS =
  "interview_id, application_id, round_number, round_name, interview_type, starts_at, ends_at, timezone, meeting_link, location, status, candidate_id, candidate_name, candidate_email, profile_picture_path, job_id, job_title, department, application_status, interviewer_ids, interviewer_names, assigned_count, feedback_count";

type ListRow = Omit<InterviewListItem, "avatarUrl"> & { profile_picture_path: string | null };

async function withAvatars(rows: ListRow[]): Promise<InterviewListItem[]> {
  const paths = [...new Set(rows.map((r) => r.profile_picture_path).filter((x): x is string => Boolean(x)))];
  const urls = new Map<string, string>();
  if (paths.length) {
    const { data } = await getSupabaseAdmin().storage.from(AVATAR_BUCKET).createSignedUrls(paths, 3600);
    for (const s of data ?? []) if (s.path && s.signedUrl) urls.set(s.path, s.signedUrl);
  }
  return rows.map(({ profile_picture_path, ...r }) => ({
    ...r,
    interviewer_ids: r.interviewer_ids ?? [],
    interviewer_names: r.interviewer_names ?? [],
    avatarUrl: profile_picture_path ? (urls.get(profile_picture_path) ?? null) : null,
  }));
}

/* ---------- Filters (list + calendar) ---------- */

export interface InterviewFilters {
  q: string;
  status: InterviewStatus | "all";
  interviewer: string | null;
  job: string | null;
  type: (typeof INTERVIEW_TYPES)[number] | "all";
}

/** HR list views. "upcoming" = scheduled and not yet ended; "rescheduled" = moved at least once. */
export const INTERVIEW_LIST_VIEWS = ["upcoming", "rescheduled", "completed", "cancelled", "all"] as const;
export type InterviewListView = (typeof INTERVIEW_LIST_VIEWS)[number];

export interface InterviewListParams extends InterviewFilters {
  show: InterviewListView;
  from: string | null;
  to: string | null;
  page: number;
}

function parseFilters(sp: SearchParamsRecord): InterviewFilters {
  const interviewer = param(sp, "interviewer");
  const job = param(sp, "job");
  return {
    q: sanitizeSearch(param(sp, "q")),
    status: oneOf(param(sp, "status"), [...INTERVIEW_STATUSES, "all"] as const, "all"),
    interviewer: isUuid(interviewer) ? interviewer : null,
    job: isUuid(job) ? job : null,
    type: oneOf(param(sp, "type"), [...INTERVIEW_TYPES, "all"] as const, "all"),
  };
}

const LEGACY_STATUS_VIEW: Record<string, InterviewListView> = { scheduled: "upcoming", completed: "completed", cancelled: "cancelled" };

export function parseInterviewListParams(sp: SearchParamsRecord): InterviewListParams {
  const from = param(sp, "from");
  const to = param(sp, "to");
  return {
    ...parseFilters(sp),
    // Older links used ?status=; map them onto the matching view.
    show: oneOf(param(sp, "show"), INTERVIEW_LIST_VIEWS, LEGACY_STATUS_VIEW[param(sp, "status")] ?? "upcoming"),
    from: isDateKey(from) ? from : null,
    to: isDateKey(to) ? to : null,
    page: pageNumber(sp),
  };
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function applyFilters(query: any, f: InterviewFilters) {
  let q = query;
  if (f.q) q = q.or(`candidate_name.ilike.*${f.q}*,candidate_email.ilike.*${f.q}*,job_title.ilike.*${f.q}*`);
  if (f.status !== "all") q = q.eq("status", f.status);
  if (f.interviewer) q = q.contains("interviewer_ids", [f.interviewer]);
  if (f.job) q = q.eq("job_id", f.job);
  if (f.type !== "all") q = q.eq("interview_type", f.type);
  return q;
}

export async function listInterviews(p: InterviewListParams, pageSize = 12): Promise<Paginated<InterviewListItem>> {
  // The view (`show`) decides the status here, not the calendar's status filter.
  let query = applyFilters(getSupabaseAdmin().from("interviews_overview").select(LIST_COLS, { count: "exact" }), { ...p, status: "all" });
  // Date range in the organisation's time zone (inclusive days).
  if (p.from) query = query.gte("starts_at", dayStartUtc(p.from).toISOString());
  if (p.to) query = query.lt("starts_at", dayStartUtc(addDays(p.to, 1)).toISOString());
  if (p.show === "upcoming") query = query.eq("status", "scheduled").gte("ends_at", new Date().toISOString());
  if (p.show === "completed" || p.show === "cancelled") query = query.eq("status", p.show);
  if (p.show === "rescheduled") {
    const { data: moved, error: movedError } = await getSupabaseAdmin().from("interview_history").select("interview_id").eq("action", "rescheduled");
    if (movedError) throw new Error(`Failed to load interviews: ${movedError.message}`);
    const ids = [...new Set((moved ?? []).map((r) => r.interview_id as string))];
    if (ids.length === 0) return { rows: [], total: 0, page: p.page, pageSize };
    query = query.in("interview_id", ids);
  }
  const from = (p.page - 1) * pageSize;
  // Upcoming reads soonest first; every other view newest first.
  const { data, error, count } = await query.order("starts_at", { ascending: p.show === "upcoming" }).range(from, from + pageSize - 1);
  if (error && error.code !== "PGRST103") throw new Error(`Failed to load interviews: ${error.message}`);
  return { rows: await withAvatars((data ?? []) as ListRow[]), total: count ?? 0, page: p.page, pageSize };
}

/* ---------- Calendar ---------- */

export const CALENDAR_VIEWS = ["month", "week", "day"] as const;
export type CalendarView = (typeof CALENDAR_VIEWS)[number];

export interface CalendarParams extends InterviewFilters {
  view: CalendarView;
  date: string; // YYYY-MM-DD anchor in ORG_TIMEZONE
}

export function parseCalendarParams(sp: SearchParamsRecord): CalendarParams {
  const date = param(sp, "date");
  return {
    ...parseFilters(sp),
    view: oneOf(param(sp, "view"), CALENDAR_VIEWS, "month"),
    date: isDateKey(date) ? date : todayKey(),
  };
}

/** First and last (exclusive) day keys shown by a calendar view. */
export function calendarRange(view: CalendarView, date: string): { start: string; end: string } {
  if (view === "day") return { start: date, end: addDays(date, 1) };
  if (view === "week") {
    const start = startOfWeek(date);
    return { start, end: addDays(start, 7) };
  }
  const first = startOfMonth(date);
  const start = startOfWeek(first);
  const nextMonth = startOfMonth(addMonths(first, 1));
  const lastWeekStart = startOfWeek(addDays(nextMonth, -1));
  return { start, end: addDays(lastWeekStart, 7) };
}

export async function listCalendarInterviews(p: CalendarParams): Promise<InterviewListItem[]> {
  const { start, end } = calendarRange(p.view, p.date);
  const { data, error } = await applyFilters(getSupabaseAdmin().from("interviews_overview").select(LIST_COLS), p)
    .gte("starts_at", dayStartUtc(start).toISOString())
    .lt("starts_at", dayStartUtc(end).toISOString())
    .order("starts_at")
    .limit(1000);
  if (error) throw new Error(`Failed to load the calendar: ${error.message}`);
  return withAvatars((data ?? []) as ListRow[]);
}

/* ---------- Dashboard ---------- */

export async function getInterviewStats(): Promise<InterviewStats> {
  const today = todayKey();
  const { data, error } = await getSupabaseAdmin().rpc("interview_dashboard_summary", {
    p_day_start: dayStartUtc(today).toISOString(),
    p_day_end: dayStartUtc(addDays(today, 1)).toISOString(),
  });
  if (error) throw new Error(`Failed to load interview statistics: ${error.message}`);
  return data as InterviewStats;
}

export async function listUpcomingInterviews(limit = 6): Promise<InterviewListItem[]> {
  const { data, error } = await getSupabaseAdmin()
    .from("interviews_overview")
    .select(LIST_COLS)
    .eq("status", "scheduled")
    .gte("ends_at", new Date().toISOString())
    .order("starts_at")
    .limit(limit);
  if (error) throw new Error(`Failed to load upcoming interviews: ${error.message}`);
  return withAvatars((data ?? []) as ListRow[]);
}

/** Scheduled interviews that have ended but were not marked completed. */
export async function listAwaitingCompletion(limit = 5): Promise<InterviewListItem[]> {
  const { data, error } = await getSupabaseAdmin()
    .from("interviews_overview")
    .select(LIST_COLS)
    .eq("status", "scheduled")
    .lt("ends_at", new Date().toISOString())
    .order("starts_at", { ascending: false })
    .limit(limit);
  if (error) throw new Error(`Failed to load interviews: ${error.message}`);
  return withAvatars((data ?? []) as ListRow[]);
}

export async function listRecentActivity(limit = 8): Promise<ActivityItem[]> {
  const { data, error } = await getSupabaseAdmin()
    .from("interview_history")
    .select("history_id, interview_id, action, reason, performed_by_name, created_at, interview:interviews ( round_name, application:applications ( candidate:candidates ( full_name ), job:jobs ( title ) ) )")
    .order("created_at", { ascending: false })
    .order("history_id", { ascending: false })
    .limit(limit);
  if (error) throw new Error(`Failed to load interview activity: ${error.message}`);
  type Raw = Omit<ActivityItem, "round_name" | "candidate_name" | "job_title"> & {
    interview: { round_name: string; application: { candidate: { full_name: string } | null; job: { title: string } | null } | null } | null;
  };
  return ((data ?? []) as unknown as Raw[]).map(({ interview, ...h }) => ({
    ...h,
    round_name: interview?.round_name ?? "Interview",
    candidate_name: interview?.application?.candidate?.full_name ?? "—",
    job_title: interview?.application?.job?.title ?? "—",
  }));
}

/* ---------- Interviewers ---------- */

type OverviewRow = Omit<InterviewerRow, "account_state" | "last_sign_in_at" | "invited_at" | "invite_count"> & { profile_id?: string | null; invited_at?: string | null; invite_count?: number };

async function overviewRows(): Promise<OverviewRow[]> {
  const { data, error } = await getSupabaseAdmin().from("interviewers_overview").select("*").order("is_active", { ascending: false }).order("full_name");
  if (error) throw new Error(`Failed to load interviewers: ${error.message}`);
  return (data ?? []) as OverviewRow[];
}

/** HR list, with each linked login's state (invited / active / deactivated). */
export async function listInterviewers(): Promise<InterviewerRow[]> {
  const rows = await overviewRows();
  const states = await getAccountStates(rows.map((r) => r.profile_id ?? null));
  return rows.map(({ profile_id, ...r }) => {
    const s = profile_id ? states.get(profile_id) : undefined;
    return { ...r, invited_at: r.invited_at ?? null, invite_count: r.invite_count ?? 0, account_state: s?.state ?? "none", last_sign_in_at: s?.lastSignInAt ?? null };
  });
}

/** Scheduling form options: active interviewers only (no Admin API calls). */
export async function listActiveInterviewers(): Promise<InterviewerOption[]> {
  const rows = await overviewRows();
  return rows
    .filter((r) => r.is_active)
    .map(({ interviewer_id, full_name, email, designation, department, has_account }) => ({ interviewer_id, full_name, email, designation, department, has_account }));
}

/* ---------- Scheduling form ---------- */

export async function listSchedulableApplications(): Promise<SchedulableApplication[]> {
  const { data, error } = await getSupabaseAdmin()
    .from("pipeline_applications")
    .select("application_id, candidate_id, candidate_name, candidate_email, job_id, job_title, department, status")
    .in("status", [...SCHEDULABLE_STATUSES])
    .order("candidate_name")
    .limit(1000);
  if (error) throw new Error(`Failed to load applications: ${error.message}`);
  return (data ?? []) as SchedulableApplication[];
}

/** One application in the form's shape (edit page; any stage). */
export async function getApplicationSummary(applicationId: string): Promise<SchedulableApplication | null> {
  if (!isUuid(applicationId)) return null;
  const { data, error } = await getSupabaseAdmin()
    .from("pipeline_applications")
    .select("application_id, candidate_id, candidate_name, candidate_email, job_id, job_title, department, status")
    .eq("application_id", applicationId)
    .maybeSingle();
  if (error) throw new Error(error.message);
  return (data as SchedulableApplication | null) ?? null;
}

export async function listInterviewFilterOptions() {
  const db = getSupabaseAdmin();
  const [jobs, interviewers] = await Promise.all([
    db.from("jobs").select("job_id, title").neq("status", "draft").order("title"),
    db.from("interviewers").select("interviewer_id, full_name").order("full_name"),
  ]);
  if (jobs.error) throw new Error(jobs.error.message);
  if (interviewers.error) throw new Error(interviewers.error.message);
  return {
    jobs: (jobs.data ?? []) as { job_id: string; title: string }[],
    interviewers: (interviewers.data ?? []) as { interviewer_id: string; full_name: string }[],
  };
}

/* ---------- Detail ---------- */

export interface InterviewRecord {
  interview_id: string;
  application_id: string;
  round_number: number;
  round_name: string;
  interview_type: StoredInterviewType;
  starts_at: string;
  ends_at: string;
  timezone: string;
  meeting_link: string | null;
  location: string | null;
  instructions: string;
  hr_notes: string;
  status: InterviewStatus;
  cancellation_reason: string | null;
  cancelled_at: string | null;
  completed_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface AssignedInterviewer {
  interviewer_id: string;
  full_name: string;
  email: string;
  designation: string;
  department: string | null;
  assigned_at: string;
}

export interface FeedbackRecord {
  feedback_id: string;
  interviewer_id: string;
  interviewer_name: string;
  interviewer_designation: string;
  technical_knowledge_rating: number;
  communication_rating: number;
  problem_solving_rating: number;
  experience_rating: number;
  overall_rating: number;
  strengths: string;
  improvement_areas: string;
  comments: string;
  recommendation: Recommendation;
  submitted_at: string;
  updated_at: string;
  /** Earlier versions (newest first), from interview_feedback_revisions (0011). Empty when never edited. */
  revisions: FeedbackRevision[];
}

export interface FeedbackRevision {
  revision_number: number;
  technical_knowledge_rating: number;
  communication_rating: number;
  problem_solving_rating: number;
  experience_rating: number;
  overall_rating: number;
  strengths: string;
  improvement_areas: string;
  comments: string;
  recommendation: Recommendation;
  recorded_at: string;
}

/** All revisions per feedback; tolerates a database without 0011 (no history yet). */
async function feedbackRevisions(interviewId: string): Promise<Map<string, (FeedbackRevision & { feedback_id: string })[]>> {
  const { data, error } = await getSupabaseAdmin()
    .from("interview_feedback_revisions")
    .select("feedback_id, revision_number, technical_knowledge_rating, communication_rating, problem_solving_rating, experience_rating, overall_rating, strengths, improvement_areas, comments, recommendation, recorded_at")
    .eq("interview_id", interviewId)
    .order("revision_number", { ascending: false });
  const map = new Map<string, (FeedbackRevision & { feedback_id: string })[]>();
  if (error) {
    if (error.code !== "PGRST205" && error.code !== "42P01") throw new Error(error.message);
    return map;
  }
  for (const r of (data ?? []) as (FeedbackRevision & { feedback_id: string })[]) map.set(r.feedback_id, [...(map.get(r.feedback_id) ?? []), r]);
  return map;
}

export interface InterviewHistoryEntry {
  history_id: number;
  action: HistoryAction;
  previous_values: Record<string, unknown> | null;
  updated_values: Record<string, unknown> | null;
  reason: string | null;
  performed_by_name: string;
  created_at: string;
}

export interface DecisionRecord {
  decision_id: string;
  interview_id: string | null;
  decision: InterviewDecision;
  decision_reason: string;
  previous_status: ApplicationStatus;
  new_status: ApplicationStatus;
  decided_by_name: string;
  decided_at: string;
}

export interface InterviewDetail {
  interview: InterviewRecord;
  application: { application_id: string; candidate_id: string; job_id: string; status: ApplicationStatus; resume_id: string | null };
  profile: CandidateProfile;
  resume: ResumeItem | null;
  job: Job;
  interviewers: AssignedInterviewer[];
  feedback: FeedbackRecord[];
  history: InterviewHistoryEntry[];
  /** Every interview of this application (all rounds), oldest first. */
  rounds: InterviewListItem[];
  decisions: DecisionRecord[];
}

const INTERVIEW_COLS =
  "interview_id, application_id, round_number, round_name, interview_type, starts_at, ends_at, timezone, meeting_link, location, instructions, hr_notes, status, cancellation_reason, cancelled_at, completed_at, created_at, updated_at";

type AssignmentRaw = { interviewer_id: string; assigned_at: string; interviewer: { full_name: string; email: string; designation: string; department: { name: string } | null } | null };

export async function getAssignedInterviewers(interviewId: string): Promise<AssignedInterviewer[]> {
  const { data, error } = await getSupabaseAdmin()
    .from("interview_assignments")
    .select("interviewer_id, assigned_at, interviewer:interviewers ( full_name, email, designation, department:departments ( name ) )")
    .eq("interview_id", interviewId);
  if (error) throw new Error(error.message);
  return ((data ?? []) as unknown as AssignmentRaw[])
    .map((a) => ({
      interviewer_id: a.interviewer_id,
      assigned_at: a.assigned_at,
      full_name: a.interviewer?.full_name ?? "Interviewer",
      email: a.interviewer?.email ?? "",
      designation: a.interviewer?.designation ?? "",
      department: a.interviewer?.department?.name ?? null,
    }))
    .sort((a, b) => a.full_name.localeCompare(b.full_name));
}

export async function getInterviewRecord(interviewId: string): Promise<InterviewRecord | null> {
  if (!isUuid(interviewId)) return null;
  const { data, error } = await getSupabaseAdmin().from("interviews").select(INTERVIEW_COLS).eq("interview_id", interviewId).maybeSingle();
  if (error) throw new Error(`Failed to load the interview: ${error.message}`);
  return (data as InterviewRecord | null) ?? null;
}

export async function getInterviewDetail(interviewId: string): Promise<InterviewDetail | null> {
  const interview = await getInterviewRecord(interviewId);
  if (!interview) return null;
  const db = getSupabaseAdmin();
  const { data: app, error } = await db.from("applications").select("application_id, candidate_id, job_id, status, resume_id").eq("application_id", interview.application_id).single();
  if (error) throw new Error(error.message);

  const [profile, job, interviewers, feedback, history, rounds, decisions, revisions] = await Promise.all([
    getCandidateProfile(db, app.candidate_id),
    getJob(app.job_id),
    getAssignedInterviewers(interviewId),
    db
      .from("interview_feedback")
      .select("feedback_id, interviewer_id, technical_knowledge_rating, communication_rating, problem_solving_rating, experience_rating, overall_rating, strengths, improvement_areas, comments, recommendation, submitted_at, updated_at, interviewer:interviewers ( full_name, designation )")
      .eq("interview_id", interviewId)
      .order("submitted_at"),
    db.from("interview_history").select("history_id, action, previous_values, updated_values, reason, performed_by_name, created_at").eq("interview_id", interviewId).order("created_at").order("history_id"),
    db.from("interviews_overview").select(LIST_COLS).eq("application_id", interview.application_id).order("starts_at"),
    db.from("interview_decisions").select("decision_id, interview_id, decision, decision_reason, previous_status, new_status, decided_by_name, decided_at").eq("application_id", interview.application_id).order("decided_at", { ascending: false }),
    feedbackRevisions(interviewId),
  ]);
  for (const r of [feedback, history, rounds, decisions]) if (r.error) throw new Error(r.error.message);
  if (!profile || !job) return null;

  type FbRaw = Omit<FeedbackRecord, "interviewer_name" | "interviewer_designation" | "revisions"> & { interviewer: { full_name: string; designation: string } | null };
  return {
    interview,
    application: app as InterviewDetail["application"],
    profile,
    resume: app.resume_id ? (profile.resumes.find((r) => r.resume_id === app.resume_id) ?? null) : null,
    job,
    interviewers,
    feedback: ((feedback.data ?? []) as unknown as FbRaw[]).map(({ interviewer, ...f }) => ({
      ...f,
      interviewer_name: interviewer?.full_name ?? "Interviewer",
      interviewer_designation: interviewer?.designation ?? "",
      // The newest revision is the current version; keep only the earlier ones.
      revisions: (revisions.get(f.feedback_id) ?? []).slice(1),
    })),
    history: (history.data ?? []) as InterviewHistoryEntry[],
    rounds: await withAvatars((rounds.data ?? []) as ListRow[]),
    decisions: (decisions.data ?? []) as DecisionRecord[],
  };
}

/** Interviews and decisions for one application (pipeline application page). */
export async function getApplicationInterviews(applicationId: string): Promise<{ interviews: InterviewListItem[]; decisions: DecisionRecord[] }> {
  if (!isUuid(applicationId)) return { interviews: [], decisions: [] };
  const db = getSupabaseAdmin();
  const [ivs, decisions] = await Promise.all([
    db.from("interviews_overview").select(LIST_COLS).eq("application_id", applicationId).order("starts_at"),
    db.from("interview_decisions").select("decision_id, interview_id, decision, decision_reason, previous_status, new_status, decided_by_name, decided_at").eq("application_id", applicationId).order("decided_at", { ascending: false }),
  ]);
  if (ivs.error) throw new Error(ivs.error.message);
  if (decisions.error) throw new Error(decisions.error.message);
  return { interviews: await withAvatars((ivs.data ?? []) as ListRow[]), decisions: (decisions.data ?? []) as DecisionRecord[] };
}
