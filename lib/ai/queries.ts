import "server-only";
import { isUuid, oneOf, pageNumber, param, sanitizeSearch, type SearchParamsRecord } from "@/lib/list-params";
import { getSupabaseAdmin } from "@/lib/supabase/admin";
import type { Paginated } from "@/lib/types";
import { withParsedDefaults, type ParsedResume } from "./schemas";
import type { CriterionKey, CriterionResult, JobScreeningConfig, Recommendation, SkillResult } from "./scoring";

export type ParsingStatus = "pending" | "processing" | "completed" | "failed" | "review_required";
export type ScreeningStatus = "pending" | "processing" | "completed" | "failed";

export interface ParsingSummary {
  parsing_id: string;
  resume_id: string | null;
  status: ParsingStatus;
  error_message: string | null;
  attempt_count: number;
  started_at: string | null;
  completed_at: string | null;
  last_attempt_at: string | null;
  review_status: "approved" | "rejected" | null;
}

export interface ParsingDetail extends ParsingSummary {
  candidate_id: string;
  resume_file_name: string;
  extracted_data: ParsedResume | null;
  model_name: string | null;
  prompt_version: string | null;
  created_at: string;
  review: { review_status: "approved" | "rejected"; applied_sections: string[]; apply_summary: Record<string, number> | null; reviewed_at: string } | null;
}

export interface ScreeningAnalysis {
  criteria: Record<CriterionKey, CriterionResult>;
  skills: SkillResult[];
  strengths: string[];
  experience: { relevant_years: number | null; relevance: string; relevant_roles: { title: string; company: string | null; reason: string }[]; summary: string };
  education: { requirement_met: string; candidate_education: string | null; summary: string };
  projects: { items: { name: string; relevance: string; technologies: string[]; reason: string }[]; summary: string };
  verification_points: string[];
  meets_pass_threshold: boolean;
  evidence_source: "approved" | "unreviewed";
}

export interface ScreeningRecord {
  screening_id: string;
  candidate_id: string;
  candidate_name: string;
  job_id: string | null;
  job_title: string;
  resume_id: string | null;
  resume_file_name: string | null;
  status: ScreeningStatus;
  overall_match_score: number | null;
  technical_skills_score: number | null;
  experience_score: number | null;
  education_score: number | null;
  projects_score: number | null;
  evidence_coverage: number | null;
  matching_skills: SkillResult[];
  missing_skills: SkillResult[];
  analysis: ScreeningAnalysis | null;
  recommendation: Recommendation | null;
  recommendation_reason: string | null;
  model_name: string | null;
  screening_version: string;
  job_configuration_snapshot: JobScreeningConfig & { evidence_source?: string };
  error_message: string | null;
  created_at: string;
  completed_at: string | null;
}

export type ScreeningListItem = Pick<
  ScreeningRecord,
  "screening_id" | "candidate_id" | "candidate_name" | "job_id" | "job_title" | "status" | "overall_match_score" | "recommendation" | "created_at" | "error_message"
>;

export interface AiSummary {
  resumes_total: number;
  parsing_pending: number;
  parsing_review_required: number;
  parsing_completed: number;
  parsing_failed: number;
  screenings_total: number;
  screenings_completed: number;
  screenings_pending: number;
  screenings_failed: number;
  candidates_screened: number;
}

const num = (v: unknown) => (v === null || v === undefined ? null : Number(v));

export async function getAiSummary(): Promise<AiSummary> {
  const { data, error } = await getSupabaseAdmin().rpc("ai_screening_summary");
  if (error) throw new Error(`Failed to load AI summary: ${error.message}`);
  return data as AiSummary;
}

/* ---------- Parsing ---------- */

const PARSING_COLS = "parsing_id, resume_id, status, error_message, attempt_count, started_at, completed_at, last_attempt_at, review:resume_parsing_reviews ( review_status )";

type ReviewEmbed<T> = T | T[] | null;
const one = <T,>(x: ReviewEmbed<T>): T | null => (Array.isArray(x) ? (x[0] ?? null) : x);

/** Latest parsing attempt per resume, for a candidate's resume list. */
export async function getLatestParsingByResume(candidateId: string): Promise<Record<string, ParsingSummary>> {
  const { data, error } = await getSupabaseAdmin()
    .from("resume_parsing_results")
    .select(PARSING_COLS)
    .eq("candidate_id", candidateId)
    .order("created_at", { ascending: false });
  if (error) throw new Error(`Failed to load parsing status: ${error.message}`);
  const out: Record<string, ParsingSummary> = {};
  for (const row of (data ?? []) as (Omit<ParsingSummary, "review_status"> & { review: ReviewEmbed<{ review_status: "approved" | "rejected" }> })[]) {
    if (!row.resume_id || out[row.resume_id]) continue;
    out[row.resume_id] = { ...row, review_status: one(row.review)?.review_status ?? null };
  }
  return out;
}

export async function getParsingDetail(parsingId: string): Promise<ParsingDetail | null> {
  if (!isUuid(parsingId)) return null;
  const { data, error } = await getSupabaseAdmin()
    .from("resume_parsing_results")
    .select(
      "parsing_id, candidate_id, resume_id, resume_file_name, status, extracted_data, error_message, attempt_count, model_name, prompt_version, started_at, completed_at, last_attempt_at, created_at, review:resume_parsing_reviews ( review_status, applied_sections, apply_summary, reviewed_at )",
    )
    .eq("parsing_id", parsingId)
    .maybeSingle();
  if (error) throw new Error(`Failed to load parsing result: ${error.message}`);
  if (!data) return null;
  const review = one(data.review as ReviewEmbed<ParsingDetail["review"]>);
  // Older extractions (parse-v1) lack newer fields; fill them so they validate.
  const extracted_data = data.extracted_data ? withParsedDefaults(data.extracted_data) : null;
  return { ...(data as unknown as ParsingDetail), extracted_data, review, review_status: review?.review_status ?? null };
}

/* ---------- Screenings ---------- */

const LIST_COLS = "screening_id, candidate_id, job_id, status, overall_match_score, recommendation, created_at, error_message, job_configuration_snapshot, candidate:candidates!inner ( full_name )";

interface RawListRow {
  screening_id: string;
  candidate_id: string;
  job_id: string | null;
  status: ScreeningStatus;
  overall_match_score: number | string | null;
  recommendation: Recommendation | null;
  created_at: string;
  error_message: string | null;
  job_configuration_snapshot: { title?: string };
  candidate: ReviewEmbed<{ full_name: string }>;
}

const toListItem = (r: RawListRow): ScreeningListItem => ({
  screening_id: r.screening_id,
  candidate_id: r.candidate_id,
  candidate_name: one(r.candidate)?.full_name ?? "—",
  job_id: r.job_id,
  job_title: r.job_configuration_snapshot?.title ?? "Deleted job",
  status: r.status,
  overall_match_score: num(r.overall_match_score),
  recommendation: r.recommendation,
  created_at: r.created_at,
  error_message: r.error_message,
});

export interface ScreeningListParams {
  q: string;
  job: string | null;
  status: ScreeningStatus | "all";
  from: string | null;
  to: string | null;
  page: number;
}

const dateParam = (v: string) => (/^\d{4}-\d{2}-\d{2}$/.test(v) ? v : null);

export function parseScreeningListParams(sp: SearchParamsRecord): ScreeningListParams {
  const job = param(sp, "job");
  return {
    q: sanitizeSearch(param(sp, "q")),
    job: isUuid(job) ? job : null,
    status: oneOf(param(sp, "status"), ["pending", "processing", "completed", "failed", "all"] as const, "all"),
    from: dateParam(param(sp, "from")),
    to: dateParam(param(sp, "to")),
    page: pageNumber(sp),
  };
}

export async function listScreenings(p: ScreeningListParams, pageSize = 12): Promise<Paginated<ScreeningListItem>> {
  let query = getSupabaseAdmin().from("resume_screenings").select(LIST_COLS, { count: "exact" });
  if (p.q) query = query.ilike("candidate.full_name", `%${p.q}%`);
  if (p.job) query = query.eq("job_id", p.job);
  if (p.status !== "all") query = query.eq("status", p.status);
  if (p.from) query = query.gte("created_at", `${p.from}T00:00:00Z`);
  if (p.to) query = query.lte("created_at", `${p.to}T23:59:59.999Z`);
  const from = (p.page - 1) * pageSize;
  const { data, error, count } = await query.order("created_at", { ascending: false }).range(from, from + pageSize - 1);
  if (error && error.code !== "PGRST103") throw new Error(`Failed to load screenings: ${error.message}`);
  return { rows: ((data ?? []) as unknown as RawListRow[]).map(toListItem), total: count ?? 0, page: p.page, pageSize };
}

export async function listRecentScreenings(limit = 5): Promise<ScreeningListItem[]> {
  const { data, error } = await getSupabaseAdmin().from("resume_screenings").select(LIST_COLS).order("created_at", { ascending: false }).limit(limit);
  if (error) throw new Error(`Failed to load screenings: ${error.message}`);
  return ((data ?? []) as unknown as RawListRow[]).map(toListItem);
}

export async function listCandidateScreenings(candidateId: string, limit = 10): Promise<ScreeningListItem[]> {
  const { data, error } = await getSupabaseAdmin()
    .from("resume_screenings")
    .select(LIST_COLS)
    .eq("candidate_id", candidateId)
    .order("created_at", { ascending: false })
    .limit(limit);
  if (error) throw new Error(`Failed to load screenings: ${error.message}`);
  return ((data ?? []) as unknown as RawListRow[]).map(toListItem);
}

export async function getScreening(screeningId: string): Promise<{ record: ScreeningRecord; history: ScreeningListItem[] } | null> {
  if (!isUuid(screeningId)) return null;
  const db = getSupabaseAdmin();
  const { data, error } = await db.from("resume_screenings").select("*, candidate:candidates ( full_name )").eq("screening_id", screeningId).maybeSingle();
  if (error) throw new Error(`Failed to load screening: ${error.message}`);
  if (!data) return null;

  const record: ScreeningRecord = {
    ...(data as unknown as ScreeningRecord),
    candidate_name: one(data.candidate as ReviewEmbed<{ full_name: string }>)?.full_name ?? "—",
    job_title: (data.job_configuration_snapshot as { title?: string })?.title ?? "Deleted job",
    overall_match_score: num(data.overall_match_score),
    technical_skills_score: num(data.technical_skills_score),
    experience_score: num(data.experience_score),
    education_score: num(data.education_score),
    projects_score: num(data.projects_score),
    evidence_coverage: num(data.evidence_coverage),
  };

  let hq = db.from("resume_screenings").select(LIST_COLS).eq("candidate_id", record.candidate_id).order("created_at", { ascending: false }).limit(20);
  hq = record.job_id ? hq.eq("job_id", record.job_id) : hq.is("job_id", null);
  const { data: hist } = await hq;
  return { record, history: ((hist ?? []) as unknown as RawListRow[]).map(toListItem) };
}

/* ---------- Job roster (applicants + latest screening) ---------- */

export interface RosterRow {
  candidate_id: string;
  full_name: string;
  email: string;
  source: "applicant" | "screened";
  has_resume: boolean;
  latest: ScreeningListItem | null;
}

export async function getJobRoster(jobId: string): Promise<RosterRow[]> {
  const db = getSupabaseAdmin();
  const [apps, screenings] = await Promise.all([
    db.from("applications").select("candidate_id, candidate:candidates ( full_name, email )").eq("job_id", jobId),
    db.from("resume_screenings").select(LIST_COLS).eq("job_id", jobId).order("created_at", { ascending: false }),
  ]);
  if (apps.error) throw new Error(apps.error.message);
  if (screenings.error) throw new Error(screenings.error.message);

  const latest = new Map<string, ScreeningListItem>();
  for (const r of (screenings.data ?? []) as unknown as RawListRow[]) if (!latest.has(r.candidate_id)) latest.set(r.candidate_id, toListItem(r));

  const rows = new Map<string, RosterRow>();
  for (const a of (apps.data ?? []) as unknown as { candidate_id: string; candidate: ReviewEmbed<{ full_name: string; email: string }> }[]) {
    const c = one(a.candidate);
    rows.set(a.candidate_id, { candidate_id: a.candidate_id, full_name: c?.full_name ?? "—", email: c?.email ?? "", source: "applicant", has_resume: false, latest: latest.get(a.candidate_id) ?? null });
  }
  for (const [cid, s] of latest) {
    if (!rows.has(cid)) rows.set(cid, { candidate_id: cid, full_name: s.candidate_name, email: "", source: "screened", has_resume: false, latest: s });
  }
  const ids = [...rows.keys()];
  if (ids.length) {
    const { data: res } = await db.from("candidate_resumes").select("candidate_id").in("candidate_id", ids);
    for (const r of res ?? []) rows.get(r.candidate_id as string)!.has_resume = true;
  }
  return [...rows.values()].sort((a, b) => (b.latest?.overall_match_score ?? -1) - (a.latest?.overall_match_score ?? -1));
}

/** Candidates with at least one resume — options for "screen a candidate". */
export async function listScreenableCandidates(limit = 300): Promise<{ candidate_id: string; full_name: string; email: string }[]> {
  const { data, error } = await getSupabaseAdmin()
    .from("candidates")
    .select("candidate_id, full_name, email, candidate_resumes!inner ( resume_id )")
    .order("full_name")
    .limit(limit);
  if (error) throw new Error(error.message);
  const seen = new Set<string>();
  return ((data ?? []) as { candidate_id: string; full_name: string; email: string }[])
    .filter((c) => (seen.has(c.candidate_id) ? false : (seen.add(c.candidate_id), true)))
    .map(({ candidate_id, full_name, email }) => ({ candidate_id, full_name, email }));
}

export async function listScreenableJobs(): Promise<{ job_id: string; title: string; status: string }[]> {
  const { data, error } = await getSupabaseAdmin().from("jobs").select("job_id, title, status").neq("status", "archived").order("title");
  if (error) throw new Error(error.message);
  return data ?? [];
}
