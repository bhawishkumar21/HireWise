import "server-only";
import { isUuid, oneOf, pageNumber, param, sanitizeSearch, type SearchParamsRecord } from "@/lib/list-params";
import { getSupabaseAdmin } from "@/lib/supabase/admin";
import { APPLICATION_STATUSES, type ApplicationStatus, type Paginated } from "@/lib/types";

/*
 * Read-only queries for the simplified HR pages (dashboard, applicants list,
 * hiring decisions). Everything reads existing tables/views; stage changes stay
 * with the Recruitment Pipeline (change_application_status()).
 */

/* ---------- Dashboard ---------- */

export interface HomeStats {
  activeJobs: number;
  applicants: number;
  upcomingInterviews: number;
  selected: number;
}

export async function getHomeStats(): Promise<HomeStats> {
  const db = getSupabaseAdmin();
  const [jobs, apps, interviews, selected] = await Promise.all([
    db.from("jobs").select("job_id", { count: "exact", head: true }).eq("status", "published"),
    db.from("applications").select("candidate_id"),
    db.from("interviews").select("interview_id", { count: "exact", head: true }).eq("status", "scheduled").gte("ends_at", new Date().toISOString()),
    db.from("applications").select("application_id", { count: "exact", head: true }).eq("status", "selected"),
  ]);
  const error = jobs.error ?? apps.error ?? interviews.error ?? selected.error;
  if (error) throw new Error(`Failed to load dashboard numbers: ${error.message}`);
  return {
    activeJobs: jobs.count ?? 0,
    // People, not applications: one candidate can apply to several jobs.
    applicants: new Set((apps.data ?? []).map((r) => r.candidate_id as string)).size,
    upcomingInterviews: interviews.count ?? 0,
    selected: selected.count ?? 0,
  };
}

/* ---------- Applicants (one row per application) ---------- */

export interface ApplicantRow {
  application_id: string;
  candidate_id: string;
  candidate_name: string;
  candidate_email: string;
  job_id: string;
  job_title: string;
  department: string;
  applied_at: string;
  status: ApplicationStatus;
  overall_match_score: number | null;
  has_resume: boolean;
}

export interface ApplicantParams {
  q: string;
  job: string | null;
  status: ApplicationStatus | "all";
  page: number;
}

export function parseApplicantParams(sp: SearchParamsRecord): ApplicantParams {
  const job = param(sp, "job");
  return {
    q: sanitizeSearch(param(sp, "q")),
    job: isUuid(job) ? job : null,
    status: oneOf(param(sp, "status"), [...APPLICATION_STATUSES, "all"] as const, "all"),
    page: pageNumber(sp),
  };
}

const APPLICANT_COLS = "application_id, candidate_id, candidate_name, candidate_email, job_id, job_title, department, applied_at, status, overall_match_score, resume_id";

type RawApplicant = Omit<ApplicantRow, "has_resume" | "overall_match_score"> & { resume_id: string | null; overall_match_score: number | string | null };

function toApplicant({ resume_id, overall_match_score, ...r }: RawApplicant): ApplicantRow {
  return { ...r, has_resume: Boolean(resume_id), overall_match_score: overall_match_score === null ? null : Number(overall_match_score) };
}

export async function listApplicants(p: ApplicantParams, pageSize = 15): Promise<Paginated<ApplicantRow>> {
  let query = getSupabaseAdmin().from("pipeline_applications").select(APPLICANT_COLS, { count: "exact" });
  if (p.q) query = query.or(`candidate_name.ilike.*${p.q}*,candidate_email.ilike.*${p.q}*,job_title.ilike.*${p.q}*`);
  if (p.job) query = query.eq("job_id", p.job);
  if (p.status !== "all") query = query.eq("status", p.status);
  const from = (p.page - 1) * pageSize;
  const { data, error, count } = await query.order("applied_at", { ascending: false }).range(from, from + pageSize - 1);
  if (error && error.code !== "PGRST103") throw new Error(`Failed to load applicants: ${error.message}`);
  return { rows: ((data ?? []) as unknown as RawApplicant[]).map(toApplicant), total: count ?? 0, page: p.page, pageSize };
}

/** Jobs that have at least one application, for the applicant filter. */
export async function listApplicantJobs(): Promise<{ job_id: string; title: string }[]> {
  const { data, error } = await getSupabaseAdmin().from("jobs").select("job_id, title").neq("status", "draft").order("title");
  if (error) throw new Error(`Failed to load jobs: ${error.message}`);
  return (data ?? []) as { job_id: string; title: string }[];
}

/** Every application of one candidate (candidate details page). */
export async function listCandidateApplications(candidateId: string): Promise<ApplicantRow[]> {
  const { data, error } = await getSupabaseAdmin()
    .from("pipeline_applications")
    .select(APPLICANT_COLS)
    .eq("candidate_id", candidateId)
    .order("applied_at", { ascending: false });
  if (error) throw new Error(`Failed to load applications: ${error.message}`);
  return ((data ?? []) as unknown as RawApplicant[]).map(toApplicant);
}

/* ---------- Hiring decisions ---------- */

export interface DecisionGroups {
  awaiting: ApplicantRow[];
  selected: ApplicantRow[];
  rejected: ApplicantRow[];
}

/**
 * Awaiting = interview completed, no final decision yet. Decisions are made on
 * the application page / pipeline, which record them through the existing
 * status change (history, e-mails and Sheets included).
 */
export async function listDecisionGroups(limit = 50): Promise<DecisionGroups> {
  const db = getSupabaseAdmin();
  const group = (status: ApplicationStatus) =>
    db.from("pipeline_applications").select(APPLICANT_COLS).eq("status", status).order("updated_at", { ascending: false }).limit(limit);
  const [awaiting, selected, rejected] = await Promise.all([group("interview_completed"), group("selected"), group("rejected")]);
  const error = awaiting.error ?? selected.error ?? rejected.error;
  if (error) throw new Error(`Failed to load hiring decisions: ${error.message}`);
  const rows = (r: typeof awaiting) => ((r.data ?? []) as unknown as RawApplicant[]).map(toApplicant);
  return { awaiting: rows(awaiting), selected: rows(selected), rejected: rows(rejected) };
}

/* ---------- Candidate interviews (candidate details page) ---------- */

export interface CandidateInterview {
  interview_id: string;
  round_name: string;
  job_title: string;
  starts_at: string;
  ends_at: string;
  timezone: string;
  status: "scheduled" | "completed" | "cancelled";
  interviewer_names: string[] | null;
}

export async function listCandidateInterviews(candidateId: string): Promise<CandidateInterview[]> {
  const { data, error } = await getSupabaseAdmin()
    .from("interviews_overview")
    .select("interview_id, round_name, job_title, starts_at, ends_at, timezone, status, interviewer_names")
    .eq("candidate_id", candidateId)
    .order("starts_at", { ascending: false });
  if (error) throw new Error(`Failed to load interviews: ${error.message}`);
  return (data ?? []) as CandidateInterview[];
}
