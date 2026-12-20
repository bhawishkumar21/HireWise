import { z } from "zod";
import { REJECTION_CATEGORIES } from "@/lib/applications/status";
import { DECISIONS, INTERVIEW_TYPES, RECOMMENDATIONS } from "./constants";
import { isDateKey, isTimeOfDay, isValidTimeZone, zonedToUtc } from "./time";

/*
 * Request schemas for the interview API. The database functions enforce the
 * same rules (and more: conflicts, duplicates, stage rules); these give the
 * form field-level messages first.
 */

const text = (max: number, label: string) => z.string().trim().max(max, { error: `${label} must be ${max.toLocaleString("en")} characters or fewer` });

const fields = {
  round_name: z.string().trim().min(2, { error: "Name the interview round" }).max(80, { error: "Keep the round name under 80 characters" }),
  interview_type: z.enum(INTERVIEW_TYPES, { error: "Choose online or on-site" }),
  date: z.string().refine(isDateKey, { error: "Choose a valid date" }),
  start_time: z.string().refine(isTimeOfDay, { error: "Choose a start time" }),
  end_time: z.string().refine(isTimeOfDay, { error: "Choose an end time" }),
  timezone: z.string().refine(isValidTimeZone, { error: "Choose a valid time zone" }),
  meeting_link: text(500, "The meeting link").optional().default(""),
  location: text(300, "The location").optional().default(""),
  instructions: text(4000, "Instructions").optional().default(""),
  hr_notes: text(4000, "HR notes").optional().default(""),
  interviewer_ids: z
    .array(z.uuid({ error: "Choose a valid interviewer" }))
    .min(1, { error: "Assign at least one interviewer" })
    .max(10, { error: "Assign at most 10 interviewers" }),
  allow_conflicts: z.boolean().optional().default(false),
};

type Shape = { interview_type: string; date: string; start_time: string; end_time: string; timezone: string; meeting_link: string; location: string };

function scheduleRules(v: Shape, ctx: z.RefinementCtx) {
  if (isTimeOfDay(v.start_time) && isTimeOfDay(v.end_time) && v.end_time <= v.start_time) {
    ctx.addIssue({ code: "custom", path: ["end_time"], message: "The end time must be later than the start time" });
  }
  if (v.interview_type === "online") {
    if (!v.meeting_link) ctx.addIssue({ code: "custom", path: ["meeting_link"], message: "Add the meeting link for an online interview" });
    else if (!/^https?:\/\/\S+$/i.test(v.meeting_link)) ctx.addIssue({ code: "custom", path: ["meeting_link"], message: "Use a full link starting with https://" });
  }
  if (v.interview_type === "onsite" && v.location.length < 3) {
    ctx.addIssue({ code: "custom", path: ["location"], message: "Add the office location for an on-site interview" });
  }
  if (isDateKey(v.date) && isTimeOfDay(v.start_time) && isValidTimeZone(v.timezone) && !zonedToUtc(v.date, v.start_time, v.timezone)) {
    ctx.addIssue({ code: "custom", path: ["start_time"], message: "This time doesn't exist in the chosen time zone (daylight-saving change)" });
  }
  if (isDateKey(v.date) && isTimeOfDay(v.end_time) && isValidTimeZone(v.timezone) && !zonedToUtc(v.date, v.end_time, v.timezone)) {
    ctx.addIssue({ code: "custom", path: ["end_time"], message: "This time doesn't exist in the chosen time zone (daylight-saving change)" });
  }
}

export const scheduleInterviewSchema = z
  .object({ application_id: z.uuid({ error: "Choose an application" }), ...fields })
  .superRefine(scheduleRules);
export type ScheduleInterviewInput = z.output<typeof scheduleInterviewSchema>;

export const updateInterviewSchema = z
  .object({ ...fields, reason: text(2000, "The reason").optional().default("") })
  .superRefine(scheduleRules);
export type UpdateInterviewInput = z.output<typeof updateInterviewSchema>;

export const conflictCheckSchema = z.object({
  application_id: z.uuid().optional(),
  exclude_interview_id: z.uuid().optional(),
  date: fields.date,
  start_time: fields.start_time,
  end_time: fields.end_time,
  timezone: fields.timezone,
  interviewer_ids: z.array(z.uuid()).max(10),
});

/* ---------- Group interviews (0013) ---------- */

/** One session for several candidates of the same job. The database checks the job, stages, duplicates and conflicts again. */
export const scheduleGroupInterviewSchema = z
  .object({
    job_id: z.uuid({ error: "Choose the job" }),
    application_ids: z
      .array(z.uuid({ error: "Choose a valid candidate" }))
      .min(2, { error: "Choose at least two candidates (use a regular interview for one candidate)" })
      .max(20, { error: "A group interview can include at most 20 candidates" })
      .refine((ids) => new Set(ids).size === ids.length, { error: "A candidate is selected twice" }),
    ...fields,
  })
  .superRefine(scheduleRules);
export type ScheduleGroupInterviewInput = z.output<typeof scheduleGroupInterviewSchema>;

/** Edit / reschedule a group session: same fields and rules as one interview. */
export const updateGroupInterviewSchema = updateInterviewSchema;
export type UpdateGroupInterviewInput = UpdateInterviewInput;

export const groupConflictCheckSchema = z.object({
  application_ids: z.array(z.uuid()).max(20),
  exclude_session_id: z.uuid().optional(),
  date: fields.date,
  start_time: fields.start_time,
  end_time: fields.end_time,
  timezone: fields.timezone,
  interviewer_ids: z.array(z.uuid()).max(10),
});

export const cancelInterviewSchema = z.object({
  reason: z.string().trim().min(5, { error: "Explain why the interview is cancelled (at least 5 characters)" }).max(2000, { error: "Keep the reason under 2,000 characters" }),
});

export const completeInterviewSchema = z.object({ note: text(2000, "The note").optional().default("") });

export const decisionSchema = z
  .object({
    decision: z.enum(DECISIONS, { error: "Choose a decision" }),
    reason: text(2000, "The reason").optional().default(""),
    rejection_category: z.enum(REJECTION_CATEGORIES, { error: "Choose a rejection category" }).optional(),
  })
  .superRefine((v, ctx) => {
    if (v.decision !== "rejected") return;
    if (!v.rejection_category) ctx.addIssue({ code: "custom", path: ["rejection_category"], message: "Choose a rejection category" });
    if (v.reason.length < 10) ctx.addIssue({ code: "custom", path: ["reason"], message: "Explain the rejection (at least 10 characters)" });
  });
export type DecisionInput = z.output<typeof decisionSchema>;

const rating = (label: string) =>
  z.number({ error: `Rate ${label}` }).int({ error: `Rate ${label}` }).min(1, { error: `Rate ${label} from 1 to 5` }).max(5, { error: `Rate ${label} from 1 to 5` });

/** Postgres timestamptz as PostgREST returns it, e.g. 2026-12-18T10:00:00.123456+00:00. */
const PG_TIMESTAMP = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{1,6})?(Z|[+-]\d{2}(:?\d{2})?)$/;

/** Mirrors submit_interview_feedback() (0011). */
export const feedbackSchema = z.object({
  technical_knowledge_rating: rating("technical skills"),
  communication_rating: rating("communication"),
  problem_solving_rating: rating("problem-solving"),
  experience_rating: rating("relevant experience"),
  overall_rating: rating("the overall performance"),
  strengths: z.string().trim().min(3, { error: "Describe the candidate's strengths" }).max(4000, { error: "Strengths must be 4,000 characters or fewer" }),
  improvement_areas: z.string().trim().min(3, { error: "Describe the candidate's weaknesses (write “None noted” if there were none)" }).max(4000, { error: "Weaknesses must be 4,000 characters or fewer" }),
  comments: z.string().trim().min(20, { error: "Add your interview notes (at least 20 characters)" }).max(4000, { error: "Notes must be 4,000 characters or fewer" }),
  recommendation: z.enum(RECOMMENDATIONS, { error: "Choose a recommendation" }),
  /** null for a first submission; the version being edited otherwise (stale edits are refused). */
  expected_updated_at: z.string().regex(PG_TIMESTAMP, { error: "Invalid version" }).nullable().optional().default(null),
});
export type FeedbackInput = z.output<typeof feedbackSchema>;

export const interviewerSchema = z.object({
  full_name: z.string().trim().min(2, { error: "Enter the interviewer's name" }).max(120, { error: "Keep the name under 120 characters" }),
  email: z
    .string()
    .trim()
    .toLowerCase()
    .max(254, { error: "This email address is too long" })
    .pipe(z.email({ error: "Enter a valid email address" })),
  designation: text(120, "The designation").optional().default(""),
  department_id: z.number().int().positive().nullable().optional().default(null),
  is_active: z.boolean().optional().default(true),
  /** Interview scheduled / rescheduled e-mails (Phase 7). */
  email_notifications: z.boolean().optional().default(true),
  /** Create only: e-mail the login invitation right away. */
  send_invite: z.boolean().optional().default(false),
});
export type InterviewerInput = z.output<typeof interviewerSchema>;
