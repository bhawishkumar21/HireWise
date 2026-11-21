import "server-only";
import type { PostgrestError } from "@supabase/supabase-js";
import { isUuid } from "@/lib/list-params";
import { getSupabaseAdmin } from "@/lib/supabase/admin";
import type { JobAction, JobStatus } from "@/lib/types";
import { todayUTC, type CreateJobInput, type UpdateJobInput } from "@/lib/validation";

/**
 * Job write operations. The database enforces the same rules with CHECK
 * constraints and triggers (migration 0002); checking here first lets the API
 * return precise, field-level messages instead of generic constraint errors.
 */

export type MutationResult<T> =
  | { ok: true; data: T }
  | { ok: false; status: number; error: string; fieldErrors?: Record<string, string[]>; dbError?: PostgrestError };

const fail = (status: number, error: string, fieldErrors?: Record<string, string[]>) =>
  ({ ok: false, status, error, fieldErrors }) as const;

const dbFail = (dbError: PostgrestError) => ({ ok: false, status: 0, error: "", dbError }) as const;

/** Where each lifecycle action may start, and where it ends. */
const ACTIONS: Record<JobAction, { from: JobStatus[]; to: JobStatus; verb: string }> = {
  publish: { from: ["draft", "closed"], to: "published", verb: "published" },
  unpublish: { from: ["published"], to: "draft", verb: "moved back to draft" },
  close: { from: ["published"], to: "closed", verb: "closed" },
  archive: { from: ["draft", "published", "closed"], to: "archived", verb: "archived" },
  restore: { from: ["archived"], to: "draft", verb: "restored as a draft" },
};

interface JobState {
  job_id: string;
  status: JobStatus;
  application_deadline: string | null;
  required_skills: string[];
}

async function loadState(jobId: string): Promise<MutationResult<JobState & { applications: number }>> {
  if (!isUuid(jobId)) return fail(404, "Job not found.");
  const supabase = getSupabaseAdmin();
  const [jobRes, countRes] = await Promise.all([
    supabase.from("jobs").select("job_id, status, application_deadline, required_skills").eq("job_id", jobId).maybeSingle(),
    supabase.from("applications").select("application_id", { count: "exact", head: true }).eq("job_id", jobId),
  ]);
  if (jobRes.error) return dbFail(jobRes.error);
  if (countRes.error) return dbFail(countRes.error);
  if (!jobRes.data) return fail(404, "Job not found.");
  return { ok: true, data: { ...(jobRes.data as JobState), applications: countRes.count ?? 0 } };
}

export async function createJob(input: CreateJobInput): Promise<MutationResult<{ job_id: string }>> {
  // created_by stays null until HR authentication exists.
  const { data, error } = await getSupabaseAdmin().from("jobs").insert(input).select("job_id").single();
  if (error) return dbFail(error);
  return { ok: true, data: { job_id: data.job_id as string } };
}

export async function updateJob(jobId: string, input: UpdateJobInput): Promise<MutationResult<{ job_id: string }>> {
  const state = await loadState(jobId);
  if (!state.ok) return state;

  if (state.data.status === "archived") {
    return fail(409, "Archived jobs are read-only. Restore the job as a draft to edit it.");
  }
  if (state.data.status === "published" && input.application_deadline && input.application_deadline < todayUTC()) {
    return fail(422, "Please fix the highlighted fields.", {
      application_deadline: ["A published job needs a deadline that is today or later"],
    });
  }

  const { error } = await getSupabaseAdmin().from("jobs").update(input).eq("job_id", jobId);
  if (error) return dbFail(error);
  return { ok: true, data: { job_id: jobId } };
}

export async function deleteJob(jobId: string): Promise<MutationResult<{ job_id: string }>> {
  const state = await loadState(jobId);
  if (!state.ok) return state;

  if (state.data.status !== "draft") {
    return fail(409, "Only draft jobs can be deleted. Archive this job instead.");
  }
  if (state.data.applications > 0) {
    return fail(409, "This job has applications and cannot be deleted. Archive it instead.");
  }

  const { error } = await getSupabaseAdmin().from("jobs").delete().eq("job_id", jobId);
  if (error) return dbFail(error);
  return { ok: true, data: { job_id: jobId } };
}

export async function changeJobStatus(
  jobId: string,
  action: JobAction,
): Promise<MutationResult<{ job_id: string; status: JobStatus; message: string }>> {
  const state = await loadState(jobId);
  if (!state.ok) return state;
  const rule = ACTIONS[action];
  const { status, application_deadline, required_skills, applications } = state.data;

  if (!rule.from.includes(status)) {
    const article = status === "archived" ? "An" : "A";
    return fail(409, `${article} ${status} job cannot be ${rule.verb}.`);
  }
  if (action === "unpublish" && applications > 0) {
    return fail(409, "This job already has applications — close it instead of unpublishing.");
  }
  if (action === "publish") {
    if (required_skills.length === 0) return fail(422, "Add at least one required skill before publishing.");
    if (application_deadline && application_deadline < todayUTC()) {
      return fail(422, "The application deadline has passed. Edit the job and choose a future date before publishing.");
    }
  }

  const { error } = await getSupabaseAdmin().from("jobs").update({ status: rule.to }).eq("job_id", jobId);
  if (error) return dbFail(error);
  return { ok: true, data: { job_id: jobId, status: rule.to, message: `Job ${rule.verb}.` } };
}
