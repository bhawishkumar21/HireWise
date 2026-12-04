import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { isUuid, oneOf, pageNumber, param, sanitizeSearch, type SearchParamsRecord } from "@/lib/list-params";
import { getSupabaseAdmin } from "@/lib/supabase/admin";
import type { Paginated } from "@/lib/types";
import { AVATAR_BUCKET } from "./storage";
import {
  EDUCATION_LEVELS,
  type CandidateListItem,
  type CandidateProfile,
  type CandidateRecord,
  type CandidateStats,
  type CandidateStatus,
  type EducationLevel,
  type ProfileActivity,
} from "./types";

export const CANDIDATES_PAGE_SIZE = 10;
const AVATAR_URL_TTL = 60 * 60;

/* ---------- Full profile (HR: service client, portal: user client) ---------- */

export async function getCandidateProfile(client: SupabaseClient, candidateId: string): Promise<CandidateProfile | null> {
  if (!isUuid(candidateId)) return null;

  const [cand, edu, exp, skills, projects, certs, resumes, apps] = await Promise.all([
    client.from("candidates").select(
      "candidate_id, user_id, full_name, email, phone, location, profile_picture_path, professional_headline, professional_summary, career_objective, linkedin_url, github_url, portfolio_url, status, created_at, updated_at",
    ).eq("candidate_id", candidateId).maybeSingle(),
    client.from("candidate_education").select("education_id, level, degree, institution, field_of_study, start_date, end_date, grade, updated_at").eq("candidate_id", candidateId).order("end_date", { ascending: false, nullsFirst: true }).order("start_date", { ascending: false }),
    client.from("candidate_experience").select("experience_id, company_name, job_title, employment_type, start_date, end_date, currently_working, description, updated_at").eq("candidate_id", candidateId).order("currently_working", { ascending: false }).order("start_date", { ascending: false }),
    client.from("candidate_skills").select("skill_id, skill_name, category").eq("candidate_id", candidateId).order("created_at"),
    client.from("candidate_projects").select("project_id, project_name, description, technologies, project_url, updated_at").eq("candidate_id", candidateId).order("created_at", { ascending: false }),
    client.from("candidate_certifications").select("certification_id, certification_name, issuing_organization, issue_date, expiry_date, credential_id, credential_url, updated_at").eq("candidate_id", candidateId).order("issue_date", { ascending: false, nullsFirst: false }),
    client.from("candidate_resumes").select("resume_id, original_file_name, storage_path, file_type, file_size, is_primary, uploaded_at").eq("candidate_id", candidateId).order("is_primary", { ascending: false }).order("uploaded_at", { ascending: false }),
    // Applications are HR data; candidates' RLS returns 0 rows here.
    client.from("applications").select("application_id", { count: "exact", head: true }).eq("candidate_id", candidateId),
  ]);

  for (const r of [cand, edu, exp, skills, projects, certs, resumes]) {
    if (r.error) throw new Error(`Failed to load candidate profile: ${r.error.message}`);
  }
  if (!cand.data) return null;
  const candidate = cand.data as CandidateRecord;

  return {
    candidate,
    avatarUrl: await signAvatar(client, candidate.profile_picture_path),
    education: (edu.data ?? []) as CandidateProfile["education"],
    experience: (exp.data ?? []) as CandidateProfile["experience"],
    skills: (skills.data ?? []) as CandidateProfile["skills"],
    projects: (projects.data ?? []) as CandidateProfile["projects"],
    certifications: (certs.data ?? []) as CandidateProfile["certifications"],
    resumes: (resumes.data ?? []) as CandidateProfile["resumes"],
    applicationCount: apps.count ?? 0,
  };
}

async function signAvatar(client: SupabaseClient, path: string | null): Promise<string | null> {
  if (!path) return null;
  const { data } = await client.storage.from(AVATAR_BUCKET).createSignedUrl(path, AVATAR_URL_TTL);
  return data?.signedUrl ?? null;
}

/** Latest changes across the candidate's sections (portal dashboard). */
export async function getProfileActivity(client: SupabaseClient, candidateId: string, limit = 6): Promise<ProfileActivity[]> {
  const { data, error } = await client
    .from("candidate_profile_activity")
    .select("section, label, changed_at")
    .eq("candidate_id", candidateId)
    .order("changed_at", { ascending: false })
    .limit(limit);
  if (error) throw new Error(`Failed to load profile activity: ${error.message}`);
  return (data ?? []) as ProfileActivity[];
}

/* ---------- HR list (service role) ---------- */

export const EXPERIENCE_BANDS = [
  { value: "0-1", label: "Under 1 year", min: 0, max: 12 },
  { value: "1-3", label: "1–3 years", min: 12, max: 36 },
  { value: "3-5", label: "3–5 years", min: 36, max: 60 },
  { value: "5-10", label: "5–10 years", min: 60, max: 120 },
  { value: "10+", label: "10+ years", min: 120, max: null },
] as const;

export const CANDIDATE_SORTS = [
  { value: "newest", label: "Newest first" },
  { value: "oldest", label: "Oldest first" },
  { value: "name", label: "Name A–Z" },
  { value: "experience", label: "Most experience" },
] as const;

export interface CandidateListParams {
  q: string;
  education: EducationLevel | "none" | "all";
  experience: (typeof EXPERIENCE_BANDS)[number]["value"] | "all";
  skill: string;
  resume: "yes" | "no" | "all";
  status: CandidateStatus | "all";
  sort: (typeof CANDIDATE_SORTS)[number]["value"];
  page: number;
}

export function parseCandidateListParams(sp: SearchParamsRecord): CandidateListParams {
  return {
    q: sanitizeSearch(param(sp, "q")),
    education: oneOf(param(sp, "education"), [...EDUCATION_LEVELS, "none", "all"] as const, "all"),
    experience: oneOf(param(sp, "experience"), [...EXPERIENCE_BANDS.map((b) => b.value), "all"] as const, "all"),
    skill: sanitizeSearch(param(sp, "skill")).slice(0, 60),
    resume: oneOf(param(sp, "resume"), ["yes", "no", "all"] as const, "all"),
    status: oneOf(param(sp, "status"), ["active", "inactive", "all"] as const, "all"),
    sort: oneOf(param(sp, "sort"), CANDIDATE_SORTS.map((s) => s.value), "newest"),
    page: pageNumber(sp),
  };
}

export async function listCandidatesPage(p: CandidateListParams, pageSize = CANDIDATES_PAGE_SIZE): Promise<Paginated<CandidateListItem>> {
  const admin = getSupabaseAdmin();
  let query = admin
    .from("candidates_overview")
    .select(
      "candidate_id, user_id, full_name, email, phone, location, professional_headline, status, profile_picture_path, created_at, highest_level, highest_degree, total_experience_months, technical_skills, resume_count, has_resume, application_count",
      { count: "exact" },
    );

  if (p.q) query = query.or(`full_name.ilike.*${p.q}*,email.ilike.*${p.q}*`);
  if (p.education === "none") query = query.is("highest_level", null);
  else if (p.education !== "all") query = query.eq("highest_level", p.education);
  if (p.experience !== "all") {
    const band = EXPERIENCE_BANDS.find((b) => b.value === p.experience)!;
    query = query.gte("total_experience_months", band.min);
    if (band.max !== null) query = query.lt("total_experience_months", band.max);
  }
  if (p.skill) query = query.ilike("skills_search", `%${p.skill.toLowerCase()}%`);
  if (p.resume !== "all") query = query.eq("has_resume", p.resume === "yes");
  if (p.status !== "all") query = query.eq("status", p.status);

  switch (p.sort) {
    case "oldest":
      query = query.order("created_at", { ascending: true });
      break;
    case "name":
      query = query.order("full_name", { ascending: true });
      break;
    case "experience":
      query = query.order("total_experience_months", { ascending: false }).order("created_at", { ascending: false });
      break;
    default:
      query = query.order("created_at", { ascending: false });
  }

  const from = (p.page - 1) * pageSize;
  const { data, error, count } = await query.range(from, from + pageSize - 1);
  if (error && error.code !== "PGRST103") throw new Error(`Failed to load candidates: ${error.message}`);
  const rows = (data ?? []) as Omit<CandidateListItem, "avatarUrl">[];

  // One batch call signs every avatar on the page.
  const paths = rows.map((r) => r.profile_picture_path).filter((x): x is string => Boolean(x));
  const urls = new Map<string, string>();
  if (paths.length > 0) {
    const { data: signed } = await admin.storage.from(AVATAR_BUCKET).createSignedUrls(paths, AVATAR_URL_TTL);
    for (const s of signed ?? []) if (s.path && s.signedUrl) urls.set(s.path, s.signedUrl);
  }

  return {
    rows: rows.map((r) => ({ ...r, avatarUrl: r.profile_picture_path ? (urls.get(r.profile_picture_path) ?? null) : null })),
    total: count ?? 0,
    page: p.page,
    pageSize,
  };
}

export async function getCandidateStats(): Promise<CandidateStats> {
  const { data, error } = await getSupabaseAdmin().rpc("candidate_stats");
  if (error) throw new Error(`Failed to load candidate statistics: ${error.message}`);
  return data as CandidateStats;
}
