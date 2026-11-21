/* Domain types shared by server and client code. Mirrors supabase/migrations/*.sql. */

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

export const JOB_STATUSES = ["draft", "published", "closed", "archived"] as const;
export type JobStatus = (typeof JOB_STATUSES)[number];

export const WORKPLACE_TYPES = ["on_site", "remote", "hybrid"] as const;
export type WorkplaceType = (typeof WORKPLACE_TYPES)[number];

export const JOB_VISIBILITIES = ["public", "internal"] as const;
export type JobVisibility = (typeof JOB_VISIBILITIES)[number];

/** Lifecycle actions exposed by POST /api/jobs/[jobId]/status. */
export const JOB_ACTIONS = ["publish", "unpublish", "close", "archive", "restore"] as const;
export type JobAction = (typeof JOB_ACTIONS)[number];

export interface Department {
  department_id: number;
  name: string;
}

/** Full job record (jobs table + department name + application count). */
export interface Job {
  job_id: string;
  title: string;
  department_id: number;
  department_name: string;
  employment_type: EmploymentType;
  workplace_type: WorkplaceType;
  location: string;
  summary: string;
  description: string;
  responsibilities: string;
  required_qualifications: string;
  preferred_qualifications: string;
  required_skills: string[];
  optional_skills: string[];
  minimum_experience: number;
  maximum_experience: number | null;
  education_requirements: string;
  application_deadline: string | null; // YYYY-MM-DD
  vacancies: number;
  visibility: JobVisibility;
  status: JobStatus;
  screening_criteria: string;
  min_passing_score: number;
  technical_skills_weight: number;
  experience_weight: number;
  education_weight: number;
  projects_weight: number;
  created_by: string | null;
  created_at: string;
  updated_at: string;
  published_at: string | null;
  closed_at: string | null;
  archived_at: string | null;
  application_count: number;
}

/** Row of the jobs_overview view, used by listings. */
export type JobListItem = Pick<
  Job,
  | "job_id"
  | "title"
  | "department_id"
  | "department_name"
  | "employment_type"
  | "workplace_type"
  | "location"
  | "status"
  | "visibility"
  | "minimum_experience"
  | "maximum_experience"
  | "application_deadline"
  | "vacancies"
  | "created_at"
  | "updated_at"
  | "application_count"
>;

export interface Paginated<T> {
  rows: T[];
  total: number;
  page: number;
  pageSize: number;
}

export interface JobStats {
  total: number;
  published: number;
  draft: number;
  closed: number;
  archived: number;
}

export interface JobFilterOptions {
  departments: Department[];
  locations: string[];
}

/* ---------- HR dashboard ---------- */

export interface DashboardSummary {
  total_candidates: number;
  candidates_last_7d: number;
  candidates_prev_7d: number;
  total_applications: number;
  applications_last_7d: number;
  applications_prev_7d: number;
  active_jobs: number;
  shortlisted_candidates: number;
  rejected_candidates: number;
  scheduled_interviews: number;
  status_counts: Partial<Record<ApplicationStatus, number>>;
  funnel: { applied: number; screened: number; shortlisted: number; interviewing: number };
}

export interface RecentApplication {
  application_id: string;
  candidate_code: string;
  full_name: string;
  email: string;
  phone: string;
  job_id: string;
  job_title: string;
  department: string;
  applied_at: string;
  status: ApplicationStatus;
  ai_overall_score: number | null;
  min_passing_score: number;
}

export interface UpcomingInterview {
  application_id: string;
  full_name: string;
  job_title: string;
  interview_start: string;
  interview_end: string;
  interviewer_name: string | null;
  interview_mode: InterviewMode | null;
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
