import "server-only";
import { JOB_SORT_OPTIONS, type JobSort } from "@/lib/labels";
import { isUuid, oneOf, pageNumber, param, sanitizeSearch, type SearchParamsRecord } from "@/lib/list-params";
import { getSupabaseAdmin } from "@/lib/supabase/admin";
import { getSupabasePublic } from "@/lib/supabase/public";
import {
  EMPLOYMENT_TYPES,
  JOB_STATUSES,
  type Department,
  type EmploymentType,
  type Job,
  type JobFilterOptions,
  type JobListItem,
  type JobStats,
  type JobStatus,
  type OpenJob,
  type Paginated,
} from "@/lib/types";

export const JOBS_PAGE_SIZE = 10;

const LIST_COLUMNS = `
  job_id, title, department_id, department_name, employment_type, workplace_type, location,
  status, visibility, minimum_experience, maximum_experience, application_deadline, vacancies,
  created_at, updated_at, application_count
`;

/* ---------- list params ---------- */

export interface JobListParams {
  q: string;
  status: JobStatus | "all";
  department: number | null;
  type: EmploymentType | "all";
  location: string;
  sort: JobSort;
  page: number;
}

export function parseJobListParams(sp: SearchParamsRecord): JobListParams {
  const dept = Number.parseInt(param(sp, "department"), 10);
  return {
    q: sanitizeSearch(param(sp, "q")),
    status: oneOf(param(sp, "status"), [...JOB_STATUSES, "all"] as const, "all"),
    department: Number.isFinite(dept) && dept > 0 ? dept : null,
    type: oneOf(param(sp, "type"), [...EMPLOYMENT_TYPES, "all"] as const, "all"),
    location: param(sp, "location").slice(0, 120),
    sort: oneOf(param(sp, "sort"), JOB_SORT_OPTIONS.map((o) => o.value), "newest"),
    page: pageNumber(sp),
  };
}

/* ---------- HR queries (service role) ---------- */

export async function listJobsPage(p: JobListParams, pageSize = JOBS_PAGE_SIZE): Promise<Paginated<JobListItem>> {
  let query = getSupabaseAdmin().from("jobs_overview").select(LIST_COLUMNS, { count: "exact" });

  if (p.q) query = query.or(`title.ilike.*${p.q}*,department_name.ilike.*${p.q}*,location.ilike.*${p.q}*`);
  if (p.status !== "all") query = query.eq("status", p.status);
  if (p.department) query = query.eq("department_id", p.department);
  if (p.type !== "all") query = query.eq("employment_type", p.type);
  if (p.location) query = query.eq("location", p.location);

  switch (p.sort) {
    case "oldest":
      query = query.order("created_at", { ascending: true });
      break;
    case "title":
      query = query.order("title", { ascending: true });
      break;
    case "deadline":
      query = query.order("application_deadline", { ascending: true, nullsFirst: false });
      break;
    case "applications":
      query = query.order("application_count", { ascending: false }).order("created_at", { ascending: false });
      break;
    default:
      query = query.order("created_at", { ascending: false });
  }

  const from = (p.page - 1) * pageSize;
  const { data, error, count } = await query.range(from, from + pageSize - 1);
  // PGRST103: page beyond the last one — treat as empty rather than failing.
  if (error && error.code !== "PGRST103") throw new Error(`Failed to load jobs: ${error.message}`);

  return {
    rows: ((data ?? []) as unknown as JobListItem[]).map(normaliseListItem),
    total: count ?? 0,
    page: p.page,
    pageSize,
  };
}

export async function listRecentJobs(limit = 5): Promise<JobListItem[]> {
  const { data, error } = await getSupabaseAdmin()
    .from("jobs_overview")
    .select(LIST_COLUMNS)
    .neq("status", "archived")
    .order("created_at", { ascending: false })
    .limit(limit);
  if (error) throw new Error(`Failed to load recent jobs: ${error.message}`);
  return ((data ?? []) as unknown as JobListItem[]).map(normaliseListItem);
}

export async function getJobStats(): Promise<JobStats> {
  const { data, error } = await getSupabaseAdmin().from("jobs").select("status");
  if (error) throw new Error(`Failed to load job statistics: ${error.message}`);
  const stats: JobStats = { total: 0, published: 0, draft: 0, closed: 0, archived: 0 };
  for (const row of (data ?? []) as { status: JobStatus }[]) {
    stats.total += 1;
    stats[row.status] += 1;
  }
  return stats;
}

export async function getJobFilterOptions(): Promise<JobFilterOptions> {
  const [departments, locRes] = await Promise.all([
    listDepartments(),
    getSupabaseAdmin().from("jobs").select("location"),
  ]);
  if (locRes.error) throw new Error(`Failed to load locations: ${locRes.error.message}`);
  const locations = [...new Set(((locRes.data ?? []) as { location: string }[]).map((r) => r.location))].sort((a, b) =>
    a.localeCompare(b),
  );
  return { departments, locations };
}

/** Full job with department name and application count, or null if missing. */
export async function getJob(jobId: string): Promise<Job | null> {
  if (!isUuid(jobId)) return null;
  const supabase = getSupabaseAdmin();

  const [jobRes, countRes] = await Promise.all([
    supabase.from("jobs").select("*, department:departments ( name )").eq("job_id", jobId).maybeSingle(),
    supabase.from("applications").select("application_id", { count: "exact", head: true }).eq("job_id", jobId),
  ]);
  if (jobRes.error) throw new Error(`Failed to load job: ${jobRes.error.message}`);
  if (countRes.error) throw new Error(`Failed to count applications: ${countRes.error.message}`);
  if (!jobRes.data) return null;

  const { department, ...row } = jobRes.data as Omit<Job, "department_name" | "application_count"> & {
    department: { name: string } | null;
  };
  return {
    ...row,
    department_name: department?.name ?? "—",
    application_count: countRes.count ?? 0,
    min_passing_score: Number(row.min_passing_score),
    minimum_experience: Number(row.minimum_experience),
    maximum_experience: row.maximum_experience === null ? null : Number(row.maximum_experience),
  };
}

export async function listDepartments(): Promise<Department[]> {
  const { data, error } = await getSupabaseAdmin().from("departments").select("department_id, name").order("name");
  if (error) throw new Error(`Failed to load departments: ${error.message}`);
  return (data ?? []) as Department[];
}

/* ---------- Public portal (anon key, RLS applies) ---------- */

/** Published, public jobs whose deadline has not passed. */
export async function listOpenJobs(): Promise<OpenJob[]> {
  const today = new Date().toISOString().slice(0, 10);
  const { data, error } = await getSupabasePublic()
    .from("jobs")
    .select("job_id, title, location, employment_type, department:departments ( name )")
    .eq("status", "published")
    .eq("visibility", "public")
    .or(`application_deadline.is.null,application_deadline.gte.${today}`)
    .order("title");
  if (error) throw new Error(`Failed to load open jobs: ${error.message}`);

  type Row = Omit<OpenJob, "department"> & { department: { name: string } | null };
  return ((data ?? []) as unknown as Row[]).map((row) => ({ ...row, department: row.department?.name ?? null }));
}

function normaliseListItem(j: JobListItem): JobListItem {
  return {
    ...j,
    minimum_experience: Number(j.minimum_experience),
    maximum_experience: j.maximum_experience === null ? null : Number(j.maximum_experience),
  };
}
