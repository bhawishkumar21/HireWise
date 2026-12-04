/* Candidate profile domain types. Mirrors supabase/migrations/0003_*.sql. */

export const CANDIDATE_STATUSES = ["active", "inactive"] as const;
export type CandidateStatus = (typeof CANDIDATE_STATUSES)[number];

export const EDUCATION_LEVELS = ["high_school", "diploma", "associate", "bachelor", "master", "doctorate", "other"] as const;
export type EducationLevel = (typeof EDUCATION_LEVELS)[number];

export const EXPERIENCE_TYPES = ["Full-time", "Part-time", "Contract", "Internship", "Freelance", "Temporary"] as const;
export type ExperienceType = (typeof EXPERIENCE_TYPES)[number];

export const SKILL_CATEGORIES = ["technical", "soft", "tool", "language", "other"] as const;
export type SkillCategory = (typeof SKILL_CATEGORIES)[number];

export const RESUME_MIME_TYPES = {
  pdf: "application/pdf",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
} as const;
export type ResumeMimeType = (typeof RESUME_MIME_TYPES)[keyof typeof RESUME_MIME_TYPES];

export const MAX_RESUME_SIZE = 5 * 1024 * 1024; // 5 MB — matches the bucket limit
export const MAX_AVATAR_SIZE = 2 * 1024 * 1024; // 2 MB
export const AVATAR_MIME_TYPES = ["image/jpeg", "image/png", "image/webp"] as const;

export interface CandidateRecord {
  candidate_id: string;
  user_id: string | null;
  full_name: string;
  email: string;
  phone: string | null;
  location: string;
  profile_picture_path: string | null;
  professional_headline: string;
  professional_summary: string;
  career_objective: string;
  linkedin_url: string | null;
  github_url: string | null;
  portfolio_url: string | null;
  status: CandidateStatus;
  created_at: string;
  updated_at: string;
}

export interface EducationItem {
  education_id: string;
  level: EducationLevel;
  degree: string;
  institution: string;
  field_of_study: string;
  start_date: string | null;
  end_date: string | null;
  grade: string;
  updated_at: string;
}

export interface ExperienceItem {
  experience_id: string;
  company_name: string;
  job_title: string;
  employment_type: ExperienceType;
  start_date: string;
  end_date: string | null;
  currently_working: boolean;
  description: string;
  updated_at: string;
}

export interface SkillItem {
  skill_id: string;
  skill_name: string;
  category: SkillCategory;
}

export interface ProjectItem {
  project_id: string;
  project_name: string;
  description: string;
  technologies: string[];
  project_url: string | null;
  updated_at: string;
}

export interface CertificationItem {
  certification_id: string;
  certification_name: string;
  issuing_organization: string;
  issue_date: string | null;
  expiry_date: string | null;
  credential_id: string | null;
  credential_url: string | null;
  updated_at: string;
}

export interface ResumeItem {
  resume_id: string;
  original_file_name: string;
  storage_path: string;
  file_type: ResumeMimeType;
  file_size: number;
  is_primary: boolean;
  uploaded_at: string;
}

export interface CandidateProfile {
  candidate: CandidateRecord;
  avatarUrl: string | null;
  education: EducationItem[];
  experience: ExperienceItem[];
  skills: SkillItem[];
  projects: ProjectItem[];
  certifications: CertificationItem[];
  resumes: ResumeItem[];
  applicationCount: number;
}

/** Row of candidates_overview, used by the HR list. */
export interface CandidateListItem {
  candidate_id: string;
  user_id: string | null;
  full_name: string;
  email: string;
  phone: string | null;
  location: string;
  professional_headline: string;
  status: CandidateStatus;
  profile_picture_path: string | null;
  created_at: string;
  highest_level: EducationLevel | null;
  highest_degree: string | null;
  total_experience_months: number;
  technical_skills: string[];
  resume_count: number;
  has_resume: boolean;
  application_count: number;
  avatarUrl: string | null;
}

export interface CandidateStats {
  total: number;
  active: number;
  with_resume: number;
  recent_30d: number;
}

export interface ProfileActivity {
  section: "education" | "experience" | "skill" | "project" | "certification" | "resume";
  label: string;
  changed_at: string;
}

/** Profile sections that hold multiple records and share CRUD plumbing. */
export const LIST_SECTIONS = ["education", "experience", "projects", "certifications", "skills"] as const;
export type ListSection = (typeof LIST_SECTIONS)[number];
