import "server-only";
import { getSupabaseAdmin } from "@/lib/supabase/admin";
import { getSupabasePublic } from "@/lib/supabase/public";
import type { Department, JobPosting, JobStatus, OpenJob } from "@/lib/types";

const JOB_SELECT = `
  job_id, title, description, location, employment_type, min_passing_score, status, created_at,
  department:departments ( department_id, name ),
  skills:job_skills_weightage ( skill_id, skill_name, weightage, is_mandatory )
`;

/** All jobs (HR view). Uses the service-role client. */
export async function listJobs(status: JobStatus | "all" = "all"): Promise<JobPosting[]> {
  let query = getSupabaseAdmin()
    .from("job_postings")
    .select(JOB_SELECT)
    .order("created_at", { ascending: false });
  if (status !== "all") query = query.eq("status", status);

  const { data, error } = await query;
  if (error) throw new Error(`Failed to load jobs: ${error.message}`);

  return ((data ?? []) as unknown as JobPosting[]).map((job) => ({
    ...job,
    min_passing_score: Number(job.min_passing_score),
    skills: [...(job.skills ?? [])]
      .map((s) => ({ ...s, weightage: Number(s.weightage) }))
      .sort((a, b) => b.weightage - a.weightage),
  }));
}

/** Open jobs for the public portal. Uses the anon client, so RLS applies. */
export async function listOpenJobs(): Promise<OpenJob[]> {
  const { data, error } = await getSupabasePublic()
    .from("job_postings")
    .select("job_id, title, location, employment_type, department:departments ( name )")
    .eq("status", "open")
    .order("title");
  if (error) throw new Error(`Failed to load open jobs: ${error.message}`);

  type Row = Omit<OpenJob, "department"> & { department: { name: string } | null };
  return ((data ?? []) as unknown as Row[]).map((row) => ({
    ...row,
    department: row.department?.name ?? null,
  }));
}

export async function listDepartments(): Promise<Department[]> {
  const { data, error } = await getSupabasePublic()
    .from("departments")
    .select("department_id, name")
    .order("name");
  if (error) throw new Error(`Failed to load departments: ${error.message}`);
  return (data ?? []) as Department[];
}
