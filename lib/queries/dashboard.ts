import "server-only";
import { APPLICATION_SORT_OPTIONS, type ApplicationSort } from "@/lib/labels";
import { oneOf, pageNumber, param, sanitizeSearch, type SearchParamsRecord } from "@/lib/list-params";
import { getSupabaseAdmin } from "@/lib/supabase/admin";
import {
  APPLICATION_STATUSES,
  type ApplicationStatus,
  type DashboardSummary,
  type Paginated,
  type RecentApplication,
  type UpcomingInterview,
} from "@/lib/types";

export const APPLICATIONS_PAGE_SIZE = 8;

/** All dashboard counters, computed in SQL by hr_dashboard_summary(). */
export async function getDashboardSummary(): Promise<DashboardSummary> {
  const { data, error } = await getSupabaseAdmin().rpc("hr_dashboard_summary");
  if (error) throw new Error(`Failed to load dashboard summary: ${error.message}`);
  return data as DashboardSummary;
}

/* ---------- Recent applications (search / filter / sort / paginate) ---------- */

export interface ApplicationListParams {
  q: string;
  status: ApplicationStatus | "all";
  sort: ApplicationSort;
  page: number;
}

export function parseApplicationListParams(sp: SearchParamsRecord): ApplicationListParams {
  return {
    q: sanitizeSearch(param(sp, "q")),
    status: oneOf(param(sp, "status"), [...APPLICATION_STATUSES, "all"] as const, "all"),
    sort: oneOf(param(sp, "sort"), APPLICATION_SORT_OPTIONS.map((o) => o.value), "newest"),
    page: pageNumber(sp),
  };
}

export async function listRecentApplications(
  p: ApplicationListParams,
  pageSize = APPLICATIONS_PAGE_SIZE,
): Promise<Paginated<RecentApplication>> {
  let query = getSupabaseAdmin()
    .from("applications_full_view")
    .select(
      "application_id, candidate_code, full_name, email, phone, job_id, job_title, department, applied_at, status, ai_overall_score, min_passing_score",
      { count: "exact" },
    );

  if (p.q) query = query.or(`full_name.ilike.*${p.q}*,email.ilike.*${p.q}*,job_title.ilike.*${p.q}*`);
  if (p.status !== "all") query = query.eq("status", p.status);

  switch (p.sort) {
    case "oldest":
      query = query.order("applied_at", { ascending: true });
      break;
    case "score":
      query = query.order("ai_overall_score", { ascending: false, nullsFirst: false }).order("applied_at", { ascending: false });
      break;
    case "name":
      query = query.order("full_name", { ascending: true });
      break;
    default:
      query = query.order("applied_at", { ascending: false });
  }

  const from = (p.page - 1) * pageSize;
  const { data, error, count } = await query.range(from, from + pageSize - 1);
  if (error && error.code !== "PGRST103") throw new Error(`Failed to load applications: ${error.message}`);

  type Row = Omit<RecentApplication, "ai_overall_score" | "min_passing_score"> & {
    ai_overall_score: number | string | null;
    min_passing_score: number | string;
  };
  return {
    rows: ((data ?? []) as unknown as Row[]).map((r) => ({
      ...r,
      ai_overall_score: r.ai_overall_score === null ? null : Number(r.ai_overall_score),
      min_passing_score: Number(r.min_passing_score),
    })),
    total: count ?? 0,
    page: p.page,
    pageSize,
  };
}

/* ---------- Upcoming interviews (read-only) ---------- */

export async function listUpcomingInterviews(limit = 5): Promise<UpcomingInterview[]> {
  const { data, error } = await getSupabaseAdmin()
    .from("applications_full_view")
    .select("application_id, full_name, job_title, interview_start, interview_end, interviewer_name, interview_mode")
    .eq("status", "scheduled")
    .gte("interview_start", new Date().toISOString())
    .order("interview_start", { ascending: true })
    .limit(limit);
  if (error) throw new Error(`Failed to load interviews: ${error.message}`);
  return (data ?? []) as UpcomingInterview[];
}
