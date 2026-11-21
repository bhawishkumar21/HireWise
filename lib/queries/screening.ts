import "server-only";

/*
 * Screening-board data (blind/full candidate cards, slots, audit history).
 * Not used by any page in Phase 2 — kept for the AI Screening, Pipeline and
 * Interviews phases, which will build their UI on top of it.
 */
import { getSupabaseAdmin, RESUME_BUCKET } from "@/lib/supabase/admin";
import type {
  ApplicationStatus,
  DashboardData,
  InterviewInfo,
  InterviewMode,
  InterviewSlot,
  ScoreBreakdown,
  ScreeningCard,
  SkillScore,
  StatusHistoryEntry,
} from "@/lib/types";

const MAX_CARDS = 200;
const RESUME_LINK_TTL_SECONDS = 60 * 60;

/** Columns shared by both views (schema.sql §4). */
const SHARED_COLUMNS = `
  application_id, candidate_code, job_id, job_title, department, min_passing_score, status,
  ai_overall_score, ai_score_breakdown, extracted_skills, missing_skills, ai_summary,
  meets_threshold, applied_at, interview_start, interview_end, interviewer_name,
  interview_mode, meeting_link
`;

interface ViewRow {
  application_id: string;
  job_id: string;
  job_title: string;
  department: string;
  min_passing_score: number | string;
  status: ApplicationStatus;
  ai_overall_score: number | string | null;
  ai_score_breakdown: unknown;
  extracted_skills: unknown;
  missing_skills: unknown;
  ai_summary: string | null;
  meets_threshold: boolean | null;
  applied_at: string;
  interview_start: string | null;
  interview_end: string | null;
  interviewer_name: string | null;
  interview_mode: InterviewMode | null;
  meeting_link: string | null;
  candidate_code: string;
  // full view only
  candidate_id?: string;
  full_name?: string;
  email?: string;
  phone?: string;
  resume_path?: string;
}

export async function getDashboardData(blind: boolean): Promise<DashboardData> {
  const supabase = getSupabaseAdmin();

  // Blind mode reads the anonymized VIEW, so PII never leaves the database.
  const viewQuery = blind
    ? supabase.from("candidates_anonymized_view").select(SHARED_COLUMNS)
    : supabase
        .from("applications_full_view")
        .select(`candidate_id, full_name, email, phone, resume_path, ${SHARED_COLUMNS}`);

  const [viewRes, slots] = await Promise.all([
    viewQuery.order("applied_at", { ascending: false }).limit(MAX_CARDS),
    getAvailableSlots(),
  ]);
  if (viewRes.error) throw new Error(`Failed to load applications: ${viewRes.error.message}`);
  const rows = (viewRes.data ?? []) as unknown as ViewRow[];

  const ids = rows.map((r) => r.application_id);
  const [history, resumeUrls] = await Promise.all([
    getHistory(ids),
    blind ? Promise.resolve(new Map<string, string>()) : signResumeUrls(rows),
  ]);

  const cards: ScreeningCard[] = rows.map((r) => ({
    application_id: r.application_id,
    candidate_code: r.candidate_code,
    job_id: r.job_id,
    job_title: r.job_title,
    department: r.department,
    min_passing_score: Number(r.min_passing_score),
    status: r.status,
    ai_overall_score: r.ai_overall_score === null ? null : Number(r.ai_overall_score),
    ai_summary: r.ai_summary,
    meets_threshold: r.meets_threshold,
    breakdown: normaliseBreakdown(r.ai_score_breakdown),
    extracted_skills: toStringArray(r.extracted_skills),
    missing_skills: toStringArray(r.missing_skills),
    applied_at: r.applied_at,
    interview: toInterview(r),
    history: history.get(r.application_id) ?? [],
    pii: blind
      ? null
      : {
          full_name: r.full_name ?? "",
          email: r.email ?? "",
          phone: r.phone ?? "",
          resume_url: r.resume_path ? (resumeUrls.get(r.resume_path) ?? null) : null,
        },
  }));

  return { blind, cards, slots };
}

export async function getAvailableSlots(): Promise<InterviewSlot[]> {
  const { data, error } = await getSupabaseAdmin()
    .from("interviewer_availability")
    .select("slot_id, start_time, end_time, interviewer:interviewers ( full_name, department:departments ( name ) )")
    .eq("is_booked", false)
    .gt("start_time", new Date().toISOString())
    .order("start_time")
    .limit(120);
  if (error) throw new Error(`Failed to load interview slots: ${error.message}`);

  type Row = {
    slot_id: string;
    start_time: string;
    end_time: string;
    interviewer: { full_name: string; department: { name: string } | null } | null;
  };
  return ((data ?? []) as unknown as Row[]).map((s) => ({
    slot_id: s.slot_id,
    start_time: s.start_time,
    end_time: s.end_time,
    interviewer_name: s.interviewer?.full_name ?? "Interviewer",
    interviewer_department: s.interviewer?.department?.name ?? null,
  }));
}

async function getHistory(applicationIds: string[]): Promise<Map<string, StatusHistoryEntry[]>> {
  const map = new Map<string, StatusHistoryEntry[]>();
  if (applicationIds.length === 0) return map;

  const { data, error } = await getSupabaseAdmin()
    .from("application_status_history")
    .select("history_id, application_id, old_status, new_status, changed_by, note, changed_at")
    .in("application_id", applicationIds)
    .order("changed_at", { ascending: true });
  if (error) throw new Error(`Failed to load status history: ${error.message}`);

  for (const row of (data ?? []) as (StatusHistoryEntry & { application_id: string })[]) {
    const { application_id, ...entry } = row;
    const list = map.get(application_id) ?? [];
    list.push(entry);
    map.set(application_id, list);
  }
  return map;
}

async function signResumeUrls(rows: ViewRow[]): Promise<Map<string, string>> {
  const paths = rows.map((r) => r.resume_path).filter((p): p is string => Boolean(p));
  const map = new Map<string, string>();
  if (paths.length === 0) return map;

  const { data, error } = await getSupabaseAdmin()
    .storage.from(RESUME_BUCKET)
    .createSignedUrls(paths, RESUME_LINK_TTL_SECONDS);
  if (error) {
    console.error("[dashboard] could not sign resume URLs", error);
    return map;
  }
  for (const item of data ?? []) {
    if (item.path && item.signedUrl) map.set(item.path, item.signedUrl);
  }
  return map;
}

function toInterview(r: ViewRow): InterviewInfo | null {
  if (!r.interview_start || !r.interview_end) return null;
  return {
    start_time: r.interview_start,
    end_time: r.interview_end,
    interviewer_name: r.interviewer_name,
    mode: r.interview_mode,
    meeting_link: r.meeting_link,
  };
}

/* ---------- JSONB normalisation (n8n output is loosely structured) ---------- */

function toStringArray(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value
    .map((v) => (typeof v === "string" ? v : isRecord(v) && typeof v.name === "string" ? v.name : null))
    .filter((v): v is string => Boolean(v && v.trim()))
    .map((v) => v.trim());
}

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

function toScore(v: unknown): number | null {
  const n = typeof v === "string" ? Number(v) : v;
  if (typeof n !== "number" || !Number.isFinite(n)) return null;
  // Accept 0–1 ratios as well as 0–100 percentages.
  const pct = n <= 1 && n >= 0 && !Number.isInteger(n) ? n * 100 : n;
  return Math.max(0, Math.min(100, Math.round(pct * 10) / 10));
}

function humanise(key: string): string {
  return key
    .replace(/_?score$/i, "")
    .replace(/[_-]+/g, " ")
    .trim()
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

/**
 * Expected (but not required) shape written by n8n:
 * {
 *   "skill_scores": [{ "skill": "React", "score": 90, "weightage": 25, "matched": true, "mandatory": true }],
 *   "experience_score": 80,
 *   "education_score": 70,
 *   "notes": "Strong frontend profile"
 * }
 */
export function normaliseBreakdown(raw: unknown): ScoreBreakdown | null {
  if (!isRecord(raw)) return null;

  const skillSource = raw.skill_scores ?? raw.skills;
  const skills: SkillScore[] = Array.isArray(skillSource)
    ? skillSource.flatMap((item): SkillScore[] => {
        if (!isRecord(item)) return [];
        const name = item.skill ?? item.skill_name ?? item.name;
        const score = toScore(item.score);
        if (typeof name !== "string" || score === null) return [];
        return [
          {
            skill: name,
            score,
            weightage: toScore(item.weightage ?? item.weight) ?? undefined,
            matched: typeof item.matched === "boolean" ? item.matched : undefined,
            mandatory: typeof item.mandatory === "boolean" ? item.mandatory : undefined,
          },
        ];
      })
    : [];

  const criteria = Object.entries(raw).flatMap(([key, value]) => {
    if (["skill_scores", "skills", "notes", "overall", "overall_score"].includes(key)) return [];
    const score = toScore(isRecord(value) ? value.score : value);
    return score === null ? [] : [{ key, label: humanise(key), score }];
  });

  const notes = typeof raw.notes === "string" ? raw.notes : null;
  if (skills.length === 0 && criteria.length === 0 && !notes) return null;
  return { skills, criteria, notes };
}
