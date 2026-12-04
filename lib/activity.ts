import "server-only";
import { STATUS_META } from "@/lib/format";
import { oneOf, pageNumber, param, type SearchParamsRecord } from "@/lib/list-params";
import { getSupabaseAdmin } from "@/lib/supabase/admin";
import type { ApplicationStatus, Paginated } from "@/lib/types";

/*
 * Activity log = hr_activity_log view (migration 0009): the new audit_logs
 * table plus the history HireWise already keeps (pipeline stage changes and
 * interview history). Read-only; nothing here writes.
 */

export const ACTIVITY_CATEGORIES = ["jobs", "pipeline", "interviews", "users", "settings", "reports"] as const;
export type ActivityCategory = (typeof ACTIVITY_CATEGORIES)[number];
export const CATEGORY_LABEL: Record<ActivityCategory, string> = {
  jobs: "Jobs",
  pipeline: "Pipeline",
  interviews: "Interviews",
  users: "Users",
  settings: "Settings",
  reports: "Reports",
};

export interface ActivityRow {
  activity_key: string;
  occurred_at: string;
  actor_id: string | null;
  actor_name: string;
  category: ActivityCategory;
  action: string;
  entity_type: string;
  entity_id: string | null;
  details: Record<string, unknown>;
}

export interface ActivityParams {
  category: ActivityCategory | "all";
  from: string | null;
  to: string | null;
  page: number;
}

const DAY = /^\d{4}-\d{2}-\d{2}$/;

export function parseActivityParams(sp: SearchParamsRecord): ActivityParams {
  return {
    category: oneOf(param(sp, "category"), [...ACTIVITY_CATEGORIES, "all"] as const, "all"),
    from: DAY.test(param(sp, "from")) ? param(sp, "from") : null,
    to: DAY.test(param(sp, "to")) ? param(sp, "to") : null,
    page: pageNumber(sp),
  };
}

export type ActivityResult = { available: false } | ({ available: true } & Paginated<ActivityRow>);

export async function listActivity(p: ActivityParams, pageSize = 25): Promise<ActivityResult> {
  let q = getSupabaseAdmin().from("hr_activity_log").select("*", { count: "exact" });
  if (p.category !== "all") q = q.eq("category", p.category);
  if (p.from) q = q.gte("occurred_at", `${p.from}T00:00:00Z`);
  if (p.to) q = q.lt("occurred_at", new Date(new Date(`${p.to}T00:00:00Z`).getTime() + 864e5).toISOString());
  const from = (p.page - 1) * pageSize;
  const { data, error, count } = await q.order("occurred_at", { ascending: false }).order("activity_key").range(from, from + pageSize - 1);
  if (error) {
    if (error.code === "PGRST205" || error.code === "42P01") return { available: false };
    if (error.code !== "PGRST103") throw new Error(`Failed to load activity: ${error.message}`);
  }
  return { available: true, rows: (data ?? []) as ActivityRow[], total: count ?? 0, page: p.page, pageSize };
}

/* ---------- Plain-language description ---------- */

const str = (v: unknown) => (typeof v === "string" && v ? v : null);
const stage = (v: unknown) => (typeof v === "string" && v in STATUS_META ? STATUS_META[v as ApplicationStatus].label : String(v ?? "—"));

const JOB_ACTION: Record<string, string> = {
  job_created: "Created job",
  job_updated: "Edited job",
  job_deleted: "Deleted draft job",
  job_publish: "Published job",
  job_unpublish: "Unpublished job",
  job_close: "Closed job",
  job_archive: "Archived job",
  job_restore: "Restored job as a draft",
};

const INTERVIEW_ACTION: Record<string, string> = {
  interview_scheduled: "Scheduled",
  interview_updated: "Updated",
  interview_rescheduled: "Rescheduled",
  interview_cancelled: "Cancelled",
  interview_completed: "Marked as completed",
  interview_feedback_submitted: "Feedback submitted for",
  interview_feedback_updated: "Feedback updated for",
  interview_decision_recorded: "Decision recorded for",
};

const SETTING_LABEL: Record<string, string> = {
  organization_name: "organization name",
  contact_email: "HR contact email",
  default_min_passing_score: "default AI pass score",
};

export function describe(r: ActivityRow): { text: string; href: string | null } {
  const d = r.details ?? {};
  switch (r.category) {
    case "pipeline": {
      const who = `${str(d.candidate) ?? "A candidate"} (${str(d.job) ?? "a job"})`;
      const href = r.entity_id ? `/hr/applications/${r.entity_id}` : null;
      if (r.action === "application_submitted") return { text: `${str(d.candidate) ?? "A candidate"} applied for ${str(d.job) ?? "a job"}`, href };
      return { text: `Moved ${who} from ${stage(d.from)} to ${stage(d.to)}`, href };
    }
    case "interviews":
      return {
        text: `${INTERVIEW_ACTION[r.action] ?? "Changed"} interview “${str(d.round) ?? "Interview"}” — ${str(d.candidate) ?? "candidate"}, ${str(d.job) ?? "job"}`,
        href: r.entity_id ? `/hr/interviews/${r.entity_id}` : null,
      };
    case "jobs":
      return {
        text: `${JOB_ACTION[r.action] ?? "Changed job"}${str(d.title) ? ` “${str(d.title)}”` : ""}`,
        href: r.entity_id && r.action !== "job_deleted" ? `/hr/jobs/${r.entity_id}` : null,
      };
    case "users": {
      const email = str(d.email) ?? "an account";
      const href = r.entity_id ? `/hr/users/${r.entity_id}` : null;
      if (r.action === "hr_access_granted") return { text: `Gave HR access to ${email}`, href };
      if (r.action === "hr_access_removed") return { text: `Removed HR access from ${email}`, href };
      if (r.action === "user_deactivated") return { text: `Deactivated ${email}`, href };
      if (r.action === "user_reactivated") return { text: `Reactivated ${email}`, href };
      if (r.action === "user_renamed") return { text: `Renamed ${email} from “${str(d.from) ?? ""}” to “${str(d.to) ?? ""}”`, href };
      return { text: `Changed ${email}`, href };
    }
    case "settings": {
      const keys = Object.keys(d).map((k) => SETTING_LABEL[k] ?? k);
      return { text: `Changed settings: ${keys.join(", ") || "no fields"}`, href: "/hr/settings" };
    }
    case "reports":
      return { text: `Downloaded ${str(d.report) ?? "a report"} (${String(d.format ?? "").toUpperCase()}, ${str(d.period) ?? ""}${str(d.job) ? `, ${str(d.job)}` : ""})`, href: "/hr/reports/downloads" };
  }
}
