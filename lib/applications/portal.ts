import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { isUuid, sanitizeSearch } from "@/lib/list-params";
import { getSupabasePublic } from "@/lib/supabase/public";
import type { ApplicationStatus, EmploymentType, Job, WorkplaceType } from "@/lib/types";

/*
 * Candidate-portal reads. Jobs come through the anonymous client (RLS: only
 * published + public). Applications come from the my_applications /
 * my_application_history views, which filter by the signed-in candidate and
 * never expose HR notes, reviewers or rejection details.
 */

export type PublicJob = Pick<
  Job,
  | "job_id"
  | "title"
  | "employment_type"
  | "workplace_type"
  | "location"
  | "summary"
  | "description"
  | "responsibilities"
  | "required_qualifications"
  | "preferred_qualifications"
  | "required_skills"
  | "optional_skills"
  | "minimum_experience"
  | "maximum_experience"
  | "education_requirements"
  | "application_deadline"
  | "vacancies"
  | "published_at"
> & { department: string | null };

export type PublicJobListItem = Pick<
  PublicJob,
  "job_id" | "title" | "department" | "employment_type" | "workplace_type" | "location" | "summary" | "application_deadline" | "required_skills" | "published_at" | "minimum_experience" | "maximum_experience"
>;

const today = () => new Date().toISOString().slice(0, 10);

type WithDept<T> = Omit<T, "department"> & { department: { name: string } | { name: string }[] | null };
const deptName = (d: WithDept<object>["department"]) => (Array.isArray(d) ? (d[0]?.name ?? null) : (d?.name ?? null));

export async function listPublicJobs(opts: { q?: string; type?: EmploymentType | "all"; workplace?: WorkplaceType | "all" } = {}): Promise<PublicJobListItem[]> {
  let query = getSupabasePublic()
    .from("jobs")
    .select("job_id, title, employment_type, workplace_type, location, summary, application_deadline, required_skills, published_at, minimum_experience, maximum_experience, department:departments ( name )")
    .eq("status", "published")
    .eq("visibility", "public")
    .or(`application_deadline.is.null,application_deadline.gte.${today()}`);
  const q = sanitizeSearch(opts.q ?? "");
  if (q) query = query.or(`title.ilike.*${q}*,location.ilike.*${q}*,summary.ilike.*${q}*`);
  if (opts.type && opts.type !== "all") query = query.eq("employment_type", opts.type);
  if (opts.workplace && opts.workplace !== "all") query = query.eq("workplace_type", opts.workplace);
  const { data, error } = await query.order("published_at", { ascending: false, nullsFirst: false }).limit(100);
  if (error) throw new Error(`Failed to load jobs: ${error.message}`);
  return ((data ?? []) as unknown as WithDept<PublicJobListItem>[]).map((r) => ({
    ...r,
    department: deptName(r.department),
    minimum_experience: Number(r.minimum_experience),
    maximum_experience: r.maximum_experience === null ? null : Number(r.maximum_experience),
  }));
}

/** A published, public job (null when missing, draft, closed, internal or archived). */
export async function getPublicJob(jobId: string): Promise<(PublicJob & { open: boolean }) | null> {
  if (!isUuid(jobId)) return null;
  const { data, error } = await getSupabasePublic()
    .from("jobs")
    .select(
      "job_id, title, employment_type, workplace_type, location, summary, description, responsibilities, required_qualifications, preferred_qualifications, required_skills, optional_skills, minimum_experience, maximum_experience, education_requirements, application_deadline, vacancies, published_at, department:departments ( name )",
    )
    .eq("job_id", jobId)
    .maybeSingle();
  if (error) throw new Error(`Failed to load the job: ${error.message}`);
  if (!data) return null;
  const row = data as unknown as WithDept<PublicJob>;
  return {
    ...row,
    department: deptName(row.department),
    minimum_experience: Number(row.minimum_experience),
    maximum_experience: row.maximum_experience === null ? null : Number(row.maximum_experience),
    open: !row.application_deadline || row.application_deadline >= today(),
  };
}

export interface MyApplication {
  application_id: string;
  job_id: string;
  job_title: string;
  department: string;
  location: string;
  employment_type: EmploymentType;
  workplace_type: WorkplaceType;
  status: ApplicationStatus;
  applied_at: string;
  updated_at: string;
  resume_file_name: string | null;
  history: { history_id: number; old_status: ApplicationStatus | null; new_status: ApplicationStatus; changed_at: string }[];
}

/** The candidate's applications with their status timelines. `client` is the user's RLS-bound client. */
export async function listMyApplications(client: SupabaseClient): Promise<MyApplication[]> {
  const [apps, history] = await Promise.all([
    client.from("my_applications").select("*").order("applied_at", { ascending: false }),
    client.from("my_application_history").select("history_id, application_id, old_status, new_status, changed_at").order("changed_at").order("history_id"),
  ]);
  if (apps.error) throw new Error(`Failed to load your applications: ${apps.error.message}`);
  if (history.error) throw new Error(`Failed to load your applications: ${history.error.message}`);
  const byApp = new Map<string, MyApplication["history"]>();
  for (const h of (history.data ?? []) as (MyApplication["history"][number] & { application_id: string })[]) {
    const list = byApp.get(h.application_id) ?? [];
    list.push({ history_id: h.history_id, old_status: h.old_status, new_status: h.new_status, changed_at: h.changed_at });
    byApp.set(h.application_id, list);
  }
  return ((apps.data ?? []) as Omit<MyApplication, "history">[]).map((a) => ({ ...a, history: byApp.get(a.application_id) ?? [] }));
}

/** Job ids the candidate has already applied to (for "Applied" markers). */
export async function myAppliedJobIds(client: SupabaseClient): Promise<Map<string, { application_id: string; status: ApplicationStatus }>> {
  const { data, error } = await client.from("my_applications").select("application_id, job_id, status");
  if (error) throw new Error(`Failed to load your applications: ${error.message}`);
  return new Map(((data ?? []) as { application_id: string; job_id: string; status: ApplicationStatus }[]).map((r) => [r.job_id, { application_id: r.application_id, status: r.status }]));
}
