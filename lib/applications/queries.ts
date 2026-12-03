import "server-only";
import { getScreening, type ScreeningRecord } from "@/lib/ai/queries";
import { getCandidateProfile } from "@/lib/candidates/queries";
import { AVATAR_BUCKET } from "@/lib/candidates/storage";
import type { CandidateProfile, ResumeItem } from "@/lib/candidates/types";
import { isUuid, oneOf, pageNumber, param, sanitizeSearch, type SearchParamsRecord } from "@/lib/list-params";
import { getJob } from "@/lib/queries/jobs";
import { getSupabaseAdmin } from "@/lib/supabase/admin";
import { APPLICATION_STATUSES, type ApplicationStatus, type Job, type Paginated } from "@/lib/types";
import type { Recommendation } from "@/lib/ai/scoring";
import type { RejectionCategory } from "./status";

/* ---------- Types ---------- */

export interface PipelineCard {
  application_id: string;
  candidate_id: string;
  candidate_name: string;
  candidate_email: string;
  avatarUrl: string | null;
  job_id: string;
  job_title: string;
  department: string;
  status: ApplicationStatus;
  applied_at: string;
  updated_at: string;
  overall_match_score: number | null;
  recommendation: Recommendation | null;
  top_skills: string[];
  assigned_to: string | null;
  assigned_name: string | null;
}

export interface HrUser {
  id: string;
  full_name: string;
  email: string;
  role: "hr" | "admin";
}

export interface PipelineParams {
  q: string;
  job: string | null;
  department: number | null;
  status: ApplicationStatus | "all";
  assigned: "all" | "me" | "unassigned" | string;
  minScore: number | null;
  from: string | null;
  to: string | null;
  view: "board" | "table";
  page: number;
}

/* ---------- Params ---------- */

const dateParam = (v: string) => (/^\d{4}-\d{2}-\d{2}$/.test(v) ? v : null);

export function parsePipelineParams(sp: SearchParamsRecord): PipelineParams {
  const job = param(sp, "job");
  const dept = Number.parseInt(param(sp, "department"), 10);
  const assigned = param(sp, "assigned");
  const score = Number.parseInt(param(sp, "score"), 10);
  return {
    q: sanitizeSearch(param(sp, "q")),
    job: isUuid(job) ? job : null,
    department: Number.isFinite(dept) && dept > 0 ? dept : null,
    status: oneOf(param(sp, "status"), [...APPLICATION_STATUSES, "all"] as const, "all"),
    assigned: assigned === "me" || assigned === "unassigned" || isUuid(assigned) ? assigned : "all",
    minScore: Number.isFinite(score) && score > 0 && score <= 100 ? score : null,
    from: dateParam(param(sp, "from")),
    to: dateParam(param(sp, "to")),
    view: param(sp, "view") === "table" ? "table" : "board",
    page: pageNumber(sp),
  };
}

const CARD_COLS =
  "application_id, candidate_id, candidate_name, candidate_email, profile_picture_path, job_id, job_title, department, status, applied_at, updated_at, overall_match_score, recommendation, top_skills, assigned_to, assigned_name";

type Q = ReturnType<ReturnType<typeof getSupabaseAdmin>["from"]>["select"] extends (...a: never[]) => infer R ? R : never;

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function applyFilters<T extends Q | any>(query: T, p: PipelineParams, actorId: string, includeStatus = true): T {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  let q = query as any;
  if (p.q) q = q.or(`candidate_name.ilike.*${p.q}*,candidate_email.ilike.*${p.q}*`);
  if (p.job) q = q.eq("job_id", p.job);
  if (p.department) q = q.eq("department_id", p.department);
  if (includeStatus && p.status !== "all") q = q.eq("status", p.status);
  if (p.assigned === "me") q = q.eq("assigned_to", actorId);
  else if (p.assigned === "unassigned") q = q.is("assigned_to", null);
  else if (p.assigned !== "all") q = q.eq("assigned_to", p.assigned);
  if (p.minScore !== null) q = q.gte("overall_match_score", p.minScore);
  if (p.from) q = q.gte("applied_at", `${p.from}T00:00:00Z`);
  if (p.to) q = q.lte("applied_at", `${p.to}T23:59:59.999Z`);
  return q;
}

async function withAvatars(rows: (Omit<PipelineCard, "avatarUrl" | "overall_match_score"> & { profile_picture_path: string | null; overall_match_score: number | string | null })[]): Promise<PipelineCard[]> {
  const paths = [...new Set(rows.map((r) => r.profile_picture_path).filter((x): x is string => Boolean(x)))];
  const urls = new Map<string, string>();
  if (paths.length) {
    const { data } = await getSupabaseAdmin().storage.from(AVATAR_BUCKET).createSignedUrls(paths, 3600);
    for (const s of data ?? []) if (s.path && s.signedUrl) urls.set(s.path, s.signedUrl);
  }
  return rows.map(({ profile_picture_path, ...r }) => ({
    ...r,
    overall_match_score: r.overall_match_score === null ? null : Number(r.overall_match_score),
    top_skills: r.top_skills ?? [],
    avatarUrl: profile_picture_path ? (urls.get(profile_picture_path) ?? null) : null,
  }));
}

/* ---------- Board & table ---------- */

export const BOARD_CARD_LIMIT = 40;

export interface BoardColumn {
  status: ApplicationStatus;
  count: number;
  cards: PipelineCard[];
}

/** Every stage with its true count (all matches) and up to BOARD_CARD_LIMIT cards. */
export async function listPipelineBoard(p: PipelineParams, actorId: string): Promise<BoardColumn[]> {
  const db = getSupabaseAdmin();
  const [countsRes, rowsRes] = await Promise.all([
    applyFilters(db.from("pipeline_applications").select("status"), p, actorId),
    applyFilters(db.from("pipeline_applications").select(CARD_COLS), p, actorId).order("updated_at", { ascending: false }).limit(1000),
  ]);
  if (countsRes.error) throw new Error(`Failed to load the pipeline: ${countsRes.error.message}`);
  if (rowsRes.error) throw new Error(`Failed to load the pipeline: ${rowsRes.error.message}`);

  const counts = new Map<ApplicationStatus, number>();
  for (const r of (countsRes.data ?? []) as { status: ApplicationStatus }[]) counts.set(r.status, (counts.get(r.status) ?? 0) + 1);

  const grouped = new Map<ApplicationStatus, typeof rowsRes.data>();
  for (const r of (rowsRes.data ?? []) as { status: ApplicationStatus }[]) {
    const list = grouped.get(r.status) ?? [];
    if (list.length < BOARD_CARD_LIMIT) list.push(r as never);
    grouped.set(r.status, list);
  }
  const allCards = await withAvatars([...grouped.values()].flat() as never);
  const byId = new Map(allCards.map((c) => [c.application_id, c]));

  return APPLICATION_STATUSES.map((status) => ({
    status,
    count: counts.get(status) ?? 0,
    cards: ((grouped.get(status) ?? []) as { application_id: string }[]).map((r) => byId.get(r.application_id)!),
  }));
}

export async function listPipelineTable(p: PipelineParams, actorId: string, pageSize = 15): Promise<Paginated<PipelineCard>> {
  const from = (p.page - 1) * pageSize;
  const { data, error, count } = await applyFilters(getSupabaseAdmin().from("pipeline_applications").select(CARD_COLS, { count: "exact" }), p, actorId)
    .order("updated_at", { ascending: false })
    .range(from, from + pageSize - 1);
  if (error && error.code !== "PGRST103") throw new Error(`Failed to load applications: ${error.message}`);
  return { rows: await withAvatars((data ?? []) as never), total: count ?? 0, page: p.page, pageSize };
}

export async function listHrUsers(): Promise<HrUser[]> {
  const { data, error } = await getSupabaseAdmin().from("profiles").select("id, full_name, email, role").in("role", ["hr", "admin"]).order("full_name");
  if (error) throw new Error(`Failed to load HR users: ${error.message}`);
  return (data ?? []) as HrUser[];
}

export async function listPipelineFilterOptions() {
  const db = getSupabaseAdmin();
  const [jobs, depts] = await Promise.all([
    db.from("jobs").select("job_id, title").neq("status", "draft").order("title"),
    db.from("departments").select("department_id, name").order("name"),
  ]);
  if (jobs.error) throw new Error(jobs.error.message);
  if (depts.error) throw new Error(depts.error.message);
  return { jobs: (jobs.data ?? []) as { job_id: string; title: string }[], departments: (depts.data ?? []) as { department_id: number; name: string }[] };
}

/* ---------- Application detail ---------- */

export interface HistoryEntry {
  history_id: number;
  old_status: ApplicationStatus | null;
  new_status: ApplicationStatus;
  changed_by: string;
  changed_by_id: string | null;
  note: string | null;
  changed_at: string;
}

export interface NoteEntry {
  note_id: string;
  author_id: string | null;
  author_name: string;
  note_content: string;
  created_at: string;
  updated_at: string;
}

export interface RejectionEntry {
  rejection_id: string;
  rejected_by_name: string;
  rejection_category: RejectionCategory;
  rejection_reason: string;
  created_at: string;
  reversed_at: string | null;
}

export interface ApplicationDetail {
  application: {
    application_id: string;
    candidate_id: string;
    job_id: string;
    status: ApplicationStatus;
    applied_at: string;
    updated_at: string;
    assigned_to: string | null;
    assigned_name: string | null;
    resume_id: string | null;
    resume_path: string | null;
    screening_id: string | null;
  };
  job: Job;
  profile: CandidateProfile;
  resume: ResumeItem | null;
  /** The linked screening, or the latest attempt for this candidate × job (may be failed). */
  screening: ScreeningRecord | null;
  history: HistoryEntry[];
  notes: NoteEntry[];
  rejections: RejectionEntry[];
}

export async function getApplicationDetail(applicationId: string): Promise<ApplicationDetail | null> {
  if (!isUuid(applicationId)) return null;
  const db = getSupabaseAdmin();
  const { data: app, error } = await db
    .from("applications")
    .select("application_id, candidate_id, job_id, status, applied_at, updated_at, assigned_to, resume_id, resume_path, screening_id, assignee:profiles!applications_assigned_to_fkey ( full_name )")
    .eq("application_id", applicationId)
    .maybeSingle();
  if (error) throw new Error(`Failed to load application: ${error.message}`);
  if (!app) return null;

  const [job, profile, history, notes, rejections, latestScreening] = await Promise.all([
    getJob(app.job_id),
    getCandidateProfile(db, app.candidate_id),
    db.from("application_status_history").select("history_id, old_status, new_status, changed_by, changed_by_id, note, changed_at").eq("application_id", applicationId).order("changed_at").order("history_id"),
    db.from("application_notes").select("note_id, author_id, author_name, note_content, created_at, updated_at").eq("application_id", applicationId).order("created_at", { ascending: false }),
    db.from("application_rejections").select("rejection_id, rejected_by_name, rejection_category, rejection_reason, created_at, reversed_at").eq("application_id", applicationId).order("created_at", { ascending: false }),
    app.screening_id
      ? Promise.resolve({ data: { screening_id: app.screening_id } })
      : db.from("resume_screenings").select("screening_id").eq("candidate_id", app.candidate_id).eq("job_id", app.job_id).order("created_at", { ascending: false }).limit(1).maybeSingle(),
  ]);
  for (const r of [history, notes, rejections]) if (r.error) throw new Error(r.error.message);
  if (!job || !profile) return null;

  const screeningId = (latestScreening.data as { screening_id: string } | null)?.screening_id ?? null;
  const screening = screeningId ? ((await getScreening(screeningId))?.record ?? null) : null;
  const assignee = (Array.isArray(app.assignee) ? app.assignee[0] : app.assignee) as { full_name: string } | null;

  return {
    application: {
      application_id: app.application_id,
      candidate_id: app.candidate_id,
      job_id: app.job_id,
      status: app.status,
      applied_at: app.applied_at,
      updated_at: app.updated_at,
      assigned_to: app.assigned_to,
      assigned_name: assignee?.full_name ?? null,
      resume_id: app.resume_id,
      resume_path: app.resume_path,
      screening_id: app.screening_id,
    },
    job,
    profile,
    resume: app.resume_id ? (profile.resumes.find((r) => r.resume_id === app.resume_id) ?? null) : null,
    screening,
    history: (history.data ?? []) as HistoryEntry[],
    notes: (notes.data ?? []) as NoteEntry[],
    rejections: (rejections.data ?? []) as RejectionEntry[],
  };
}

/* ---------- Dashboard ---------- */

export interface ActivityEntry {
  history_id: number;
  application_id: string;
  candidate_name: string;
  job_title: string;
  old_status: ApplicationStatus | null;
  new_status: ApplicationStatus;
  changed_by: string;
  changed_at: string;
}

export async function getPipelineDashboard(): Promise<{ needsReview: PipelineCard[]; activity: ActivityEntry[] }> {
  const db = getSupabaseAdmin();
  const [review, activity] = await Promise.all([
    db.from("pipeline_applications").select(CARD_COLS).eq("status", "under_review").order("applied_at", { ascending: true }).limit(5),
    db
      .from("application_status_history")
      .select("history_id, application_id, old_status, new_status, changed_by, changed_at, application:applications ( candidate:candidates ( full_name ), job:jobs ( title ) )")
      .order("changed_at", { ascending: false })
      .order("history_id", { ascending: false })
      .limit(8),
  ]);
  if (review.error) throw new Error(review.error.message);
  if (activity.error) throw new Error(activity.error.message);

  type Raw = Omit<ActivityEntry, "candidate_name" | "job_title"> & { application: { candidate: { full_name: string } | null; job: { title: string } | null } | null };
  return {
    needsReview: await withAvatars((review.data ?? []) as never),
    activity: ((activity.data ?? []) as unknown as Raw[]).map(({ application, ...h }) => ({
      ...h,
      candidate_name: application?.candidate?.full_name ?? "—",
      job_title: application?.job?.title ?? "—",
    })),
  };
}
