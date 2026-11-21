/* Domain types shared by server and client code. Mirrors supabase/schema.sql. */

export const APPLICATION_STATUSES = [
  "submitted",
  "pending_hr",
  "approved",
  "rejected",
  "scheduled",
] as const;
export type ApplicationStatus = (typeof APPLICATION_STATUSES)[number];

export const EMPLOYMENT_TYPES = ["Full-time", "Part-time", "Contract", "Internship"] as const;
export type EmploymentType = (typeof EMPLOYMENT_TYPES)[number];

export const INTERVIEW_MODES = ["online", "onsite", "phone"] as const;
export type InterviewMode = (typeof INTERVIEW_MODES)[number];

export type JobStatus = "open" | "closed";

export interface Department {
  department_id: number;
  name: string;
}

export interface JobSkill {
  skill_id: string;
  skill_name: string;
  weightage: number;
  is_mandatory: boolean;
}

export interface JobPosting {
  job_id: string;
  title: string;
  description: string;
  location: string;
  employment_type: EmploymentType;
  min_passing_score: number;
  status: JobStatus;
  created_at: string;
  department: Department | null;
  skills: JobSkill[];
}

/** Lightweight job shape for the public application form. */
export interface OpenJob {
  job_id: string;
  title: string;
  location: string;
  employment_type: EmploymentType;
  department: string | null;
}

/* ---------- AI screening output (written by n8n into JSONB columns) ---------- */

export interface SkillScore {
  skill: string;
  score: number; // 0–100
  weightage?: number;
  matched?: boolean;
  mandatory?: boolean;
}

/** Normalised view of `applications.ai_score_breakdown`. */
export interface ScoreBreakdown {
  skills: SkillScore[];
  /** Any other numeric top-level criteria, e.g. experience_score, education_score. */
  criteria: { key: string; label: string; score: number }[];
  notes: string | null;
}

export interface StatusHistoryEntry {
  history_id: number;
  old_status: ApplicationStatus | null;
  new_status: ApplicationStatus;
  changed_by: string;
  note: string | null;
  changed_at: string;
}

export interface CandidatePII {
  full_name: string;
  email: string;
  phone: string;
  resume_url: string | null;
}

export interface InterviewInfo {
  start_time: string;
  end_time: string;
  interviewer_name: string | null;
  mode: InterviewMode | null;
  meeting_link: string | null;
}

/** One application card on the dashboard. `pii` is null in blind mode. */
export interface ScreeningCard {
  application_id: string;
  candidate_code: string;
  job_id: string;
  job_title: string;
  department: string;
  min_passing_score: number;
  status: ApplicationStatus;
  ai_overall_score: number | null;
  ai_summary: string | null;
  meets_threshold: boolean | null;
  breakdown: ScoreBreakdown | null;
  extracted_skills: string[];
  missing_skills: string[];
  applied_at: string;
  interview: InterviewInfo | null;
  history: StatusHistoryEntry[];
  pii: CandidatePII | null;
}

export interface InterviewSlot {
  slot_id: string;
  start_time: string;
  end_time: string;
  interviewer_name: string;
  interviewer_department: string | null;
}

export interface DashboardData {
  blind: boolean;
  cards: ScreeningCard[];
  slots: InterviewSlot[];
}

/* ---------- API contracts ---------- */

export interface ApiError {
  error: string;
  fieldErrors?: Record<string, string[] | undefined>;
}

export type NotificationResult = "sent" | "failed" | "skipped";

export interface ApplyResponse {
  application_id: string;
  notification: NotificationResult;
}

export interface DecisionResponse {
  application_id: string;
  status: ApplicationStatus;
  notification: NotificationResult;
}

export interface CreateJobResponse {
  job_id: string;
}
