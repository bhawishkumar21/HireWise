import "server-only";
import type { PostgrestError } from "@supabase/supabase-js";
import { jsonError, mutationErrorResponse } from "@/lib/api";
import type { HrActor } from "@/lib/hr-auth";
import { isUuid } from "@/lib/list-params";
import { queueEmailDispatch } from "@/lib/notifications/service";
import { getSupabaseAdmin } from "@/lib/supabase/admin";
import type { ApplicationStatus } from "@/lib/types";
import { zonedToUtc } from "./time";
import type { DecisionInput, InterviewerInput, ScheduleGroupInterviewInput, ScheduleInterviewInput, UpdateGroupInterviewInput, UpdateInterviewInput } from "./validation";

/*
 * Interview writes. Every change goes through a database function
 * (0006_phase6_interviews.sql) that validates it, locks the affected
 * interviewers, writes interview_history and the Phase 7 outbox event, and
 * moves the application through change_application_status() — all in one
 * transaction. E-mails are queued by the 0007 triggers in that same
 * transaction; queueEmailDispatch() only hands them to n8n afterwards.
 */

export interface Conflict {
  kind: "interviewer" | "candidate";
  interviewer_id: string | null;
  interviewer_name: string | null;
  interview_id: string;
  candidate_name: string;
  job_title: string;
  round_name: string;
  starts_at: string;
  ends_at: string;
  timezone: string;
}

export type InterviewResult<T> =
  | { ok: true; data: T }
  | { ok: false; status: number; error: string; fieldErrors?: Record<string, string[]>; dbError?: PostgrestError; conflicts?: Conflict[] };

const ok = <T>(data: T): InterviewResult<T> => ({ ok: true, data });
const fail = (status: number, error: string, fieldErrors?: Record<string, string[]>) => ({ ok: false, status, error, fieldErrors }) as const;

function dbFail(e: PostgrestError): InterviewResult<never> {
  if (e.code === "HR409" && e.hint === "interview_conflict") {
    let conflicts: Conflict[] = [];
    try {
      conflicts = JSON.parse(e.details ?? "[]") as Conflict[];
    } catch {
      /* keep empty */
    }
    return { ok: false, status: 409, error: e.message, conflicts };
  }
  // 0013 not applied yet: the group functions don't exist.
  if (e.code === "PGRST202" && /group_interview|interview_session/.test(e.message)) return fail(503, GROUP_UNAVAILABLE);
  if (e.code === "23505" && /uq_interview_scheduled_round/.test(e.message)) {
    return fail(409, "This round is already scheduled for the application. Reschedule it instead of booking it twice.");
  }
  return { ok: false, status: 0, error: "", dbError: e };
}

/** HTTP response for a failed InterviewResult (conflicts are returned as data). */
export function interviewErrorResponse(r: Extract<InterviewResult<unknown>, { ok: false }>, context: string): Response {
  if (r.conflicts) return Response.json({ error: r.error, conflicts: r.conflicts }, { status: 409 });
  if (r.dbError) return mutationErrorResponse({ ok: false, status: 0, error: "", dbError: r.dbError }, context);
  return jsonError(r.status, r.error, r.fieldErrors);
}

function instants(v: { date: string; start_time: string; end_time: string; timezone: string }) {
  const start = zonedToUtc(v.date, v.start_time, v.timezone);
  const end = zonedToUtc(v.date, v.end_time, v.timezone);
  if (!start || !end) return null;
  return { start: start.toISOString(), end: end.toISOString() };
}

export const GROUP_UNAVAILABLE = "Group interviews are not available yet: apply database migration 0013_group_interviews.sql first.";

const BAD_TIME = fail(422, "Please fix the highlighted fields.", { start_time: ["This time doesn't exist in the chosen time zone"] });

/* ---------- Schedule / edit ---------- */

export async function scheduleInterview(input: ScheduleInterviewInput, actor: HrActor): Promise<InterviewResult<{ interview_id: string; round_number: number; conflicts_overridden: number }>> {
  const t = instants(input);
  if (!t) return BAD_TIME;
  if (new Date(t.start).getTime() <= Date.now()) return fail(422, "Please fix the highlighted fields.", { date: ["The interview must start in the future"] });
  const { data, error } = await getSupabaseAdmin().rpc("schedule_interview", {
    p_actor: actor.id,
    p_application_id: input.application_id,
    p_round_name: input.round_name,
    p_interview_type: input.interview_type,
    p_starts_at: t.start,
    p_ends_at: t.end,
    p_timezone: input.timezone,
    p_meeting_link: input.meeting_link || null,
    p_location: input.location || null,
    p_instructions: input.instructions,
    p_hr_notes: input.hr_notes,
    p_interviewer_ids: input.interviewer_ids,
    p_allow_conflicts: input.allow_conflicts,
  });
  if (error) return dbFail(error);
  queueEmailDispatch();
  return ok(data);
}

export async function updateInterview(interviewId: string, input: UpdateInterviewInput, actor: HrActor): Promise<InterviewResult<{ interview_id: string; action: "updated" | "rescheduled"; conflicts_overridden: number }>> {
  if (!isUuid(interviewId)) return fail(404, "Interview not found.");
  const t = instants(input);
  if (!t) return BAD_TIME;
  const { data, error } = await getSupabaseAdmin().rpc("update_interview", {
    p_actor: actor.id,
    p_interview_id: interviewId,
    p_round_name: input.round_name,
    p_interview_type: input.interview_type,
    p_starts_at: t.start,
    p_ends_at: t.end,
    p_timezone: input.timezone,
    p_meeting_link: input.meeting_link || null,
    p_location: input.location || null,
    p_instructions: input.instructions,
    p_hr_notes: input.hr_notes,
    p_interviewer_ids: input.interviewer_ids,
    p_reason: input.reason || null,
    p_allow_conflicts: input.allow_conflicts,
  });
  if (error) return dbFail(error);
  queueEmailDispatch();
  return ok(data);
}

export async function checkConflicts(v: {
  application_id?: string;
  exclude_interview_id?: string;
  date: string;
  start_time: string;
  end_time: string;
  timezone: string;
  interviewer_ids: string[];
}): Promise<InterviewResult<{ conflicts: Conflict[] }>> {
  const t = instants(v);
  if (!t || t.end <= t.start) return ok({ conflicts: [] });
  const { data, error } = await getSupabaseAdmin().rpc("interview_conflicts", {
    p_interviewer_ids: v.interviewer_ids,
    p_starts_at: t.start,
    p_ends_at: t.end,
    p_application_id: v.application_id ?? null,
    p_exclude_interview: v.exclude_interview_id ?? null,
  });
  if (error) return dbFail(error);
  return ok({ conflicts: (data ?? []) as Conflict[] });
}

/* ---------- Status changes ---------- */

export async function cancelInterview(interviewId: string, reason: string, actor: HrActor): Promise<InterviewResult<{ application_status: ApplicationStatus }>> {
  if (!isUuid(interviewId)) return fail(404, "Interview not found.");
  const { data, error } = await getSupabaseAdmin().rpc("cancel_interview", { p_actor: actor.id, p_interview_id: interviewId, p_reason: reason });
  if (error) return dbFail(error);
  return ok(data);
}

export async function completeInterview(interviewId: string, note: string, actor: HrActor): Promise<InterviewResult<{ application_status: ApplicationStatus }>> {
  if (!isUuid(interviewId)) return fail(404, "Interview not found.");
  const { data, error } = await getSupabaseAdmin().rpc("complete_interview", { p_actor: actor.id, p_interview_id: interviewId, p_note: note || null });
  if (error) return dbFail(error);
  return ok(data);
}

export async function recordDecision(interviewId: string, input: DecisionInput, actor: HrActor): Promise<InterviewResult<{ decision_id: string; application_status: ApplicationStatus }>> {
  if (!isUuid(interviewId)) return fail(404, "Interview not found.");
  const { data, error } = await getSupabaseAdmin().rpc("record_interview_decision", {
    p_actor: actor.id,
    p_interview_id: interviewId,
    p_decision: input.decision,
    p_reason: input.reason || null,
    p_rejection_category: input.decision === "rejected" ? (input.rejection_category ?? null) : null,
  });
  if (error) return dbFail(error);
  queueEmailDispatch();
  return ok(data);
}

/* ---------- Group interviews (0013_group_interviews.sql) ----------
 * One interview_sessions row holds the shared meeting details; every
 * candidate keeps their own interviews row (status, feedback, history,
 * decision, e-mails). The session functions write all of it in one
 * transaction, exactly like the individual functions above.
 */

export async function scheduleGroupInterview(input: ScheduleGroupInterviewInput, actor: HrActor): Promise<InterviewResult<{ session_id: string; interview_ids: string[]; participants: number; conflicts_overridden: number }>> {
  const t = instants(input);
  if (!t) return BAD_TIME;
  if (new Date(t.start).getTime() <= Date.now()) return fail(422, "Please fix the highlighted fields.", { date: ["The interview must start in the future"] });
  const { data, error } = await getSupabaseAdmin().rpc("schedule_group_interview", {
    p_actor: actor.id,
    p_job_id: input.job_id,
    p_application_ids: input.application_ids,
    p_round_name: input.round_name,
    p_interview_type: input.interview_type,
    p_starts_at: t.start,
    p_ends_at: t.end,
    p_timezone: input.timezone,
    p_meeting_link: input.meeting_link || null,
    p_location: input.location || null,
    p_instructions: input.instructions,
    p_hr_notes: input.hr_notes,
    p_interviewer_ids: input.interviewer_ids,
    p_allow_conflicts: input.allow_conflicts,
  });
  if (error) return dbFail(error);
  queueEmailDispatch();
  return ok(data);
}

export async function updateGroupInterview(sessionId: string, input: UpdateGroupInterviewInput, actor: HrActor): Promise<InterviewResult<{ session_id: string; action: "updated" | "rescheduled"; participants: number; conflicts_overridden: number }>> {
  if (!isUuid(sessionId)) return fail(404, "Group interview not found.");
  const t = instants(input);
  if (!t) return BAD_TIME;
  const { data, error } = await getSupabaseAdmin().rpc("update_group_interview", {
    p_actor: actor.id,
    p_session_id: sessionId,
    p_round_name: input.round_name,
    p_interview_type: input.interview_type,
    p_starts_at: t.start,
    p_ends_at: t.end,
    p_timezone: input.timezone,
    p_meeting_link: input.meeting_link || null,
    p_location: input.location || null,
    p_instructions: input.instructions,
    p_hr_notes: input.hr_notes,
    p_interviewer_ids: input.interviewer_ids,
    p_reason: input.reason || null,
    p_allow_conflicts: input.allow_conflicts,
  });
  if (error) return dbFail(error);
  queueEmailDispatch();
  return ok(data);
}

export async function cancelGroupInterview(sessionId: string, reason: string, actor: HrActor): Promise<InterviewResult<{ session_id: string; cancelled: number }>> {
  if (!isUuid(sessionId)) return fail(404, "Group interview not found.");
  const { data, error } = await getSupabaseAdmin().rpc("cancel_group_interview", { p_actor: actor.id, p_session_id: sessionId, p_reason: reason });
  if (error) return dbFail(error);
  return ok(data);
}

export async function completeGroupInterview(sessionId: string, note: string, actor: HrActor): Promise<InterviewResult<{ session_id: string; completed: number }>> {
  if (!isUuid(sessionId)) return fail(404, "Group interview not found.");
  const { data, error } = await getSupabaseAdmin().rpc("complete_group_interview", { p_actor: actor.id, p_session_id: sessionId, p_note: note || null });
  if (error) return dbFail(error);
  return ok(data);
}

export async function checkGroupConflicts(v: {
  application_ids: string[];
  exclude_session_id?: string;
  date: string;
  start_time: string;
  end_time: string;
  timezone: string;
  interviewer_ids: string[];
}): Promise<InterviewResult<{ conflicts: Conflict[] }>> {
  const t = instants(v);
  if (!t || t.end <= t.start) return ok({ conflicts: [] });
  const { data, error } = await getSupabaseAdmin().rpc("interview_session_conflicts", {
    p_interviewer_ids: v.interviewer_ids,
    p_starts_at: t.start,
    p_ends_at: t.end,
    p_application_ids: v.application_ids,
    p_exclude_session: v.exclude_session_id ?? null,
  });
  if (error) return dbFail(error);
  return ok({ conflicts: (data ?? []) as Conflict[] });
}

/* ---------- Interviewers ---------- */

function interviewerDbFail(e: PostgrestError): InterviewResult<never> {
  if (e.code === "23505") return fail(409, "An interviewer with this email address already exists.", { email: ["Already in use"] });
  if (e.code === "23503") return fail(422, "Choose a valid department.", { department_id: ["Choose a valid department"] });
  return dbFail(e);
}

export async function createInterviewer(input: InterviewerInput, actor: HrActor): Promise<InterviewResult<{ interviewer_id: string }>> {
  const { data, error } = await getSupabaseAdmin()
    .from("interviewers")
    .insert({ full_name: input.full_name, email: input.email, designation: input.designation, department_id: input.department_id, is_active: input.is_active, email_notifications: input.email_notifications, created_by: actor.id })
    .select("interviewer_id")
    .single();
  if (error) return interviewerDbFail(error);
  return ok({ interviewer_id: data.interviewer_id as string });
}

export async function updateInterviewer(interviewerId: string, input: InterviewerInput): Promise<InterviewResult<{ interviewer_id: string; wasActive: boolean }>> {
  if (!isUuid(interviewerId)) return fail(404, "Interviewer not found.");
  const db = getSupabaseAdmin();
  const { data: current, error: readErr } = await db.from("interviewers").select("email, is_active").eq("interviewer_id", interviewerId).maybeSingle();
  if (readErr) return interviewerDbFail(readErr);
  if (!current) return fail(404, "Interviewer not found.");
  const patch: Record<string, unknown> = {
    full_name: input.full_name,
    email: input.email,
    designation: input.designation,
    department_id: input.department_id,
    is_active: input.is_active,
    email_notifications: input.email_notifications,
  };
  // A new address needs its own login: unlink the old one and start over.
  if (current.email !== input.email) Object.assign(patch, { profile_id: null, invited_at: null, invited_by: null, invite_count: 0 });
  const { error } = await db.from("interviewers").update(patch).eq("interviewer_id", interviewerId);
  if (error) return interviewerDbFail(error);
  return ok({ interviewer_id: interviewerId, wasActive: current.is_active as boolean });
}
