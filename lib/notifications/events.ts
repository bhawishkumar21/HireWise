import "server-only";
import { z } from "zod";
import type { EmailEventType } from "@/lib/notifications/templates";

/**
 * The internal event types (database enum) and the `event_type` sent to the
 * single n8n webhook, where a Switch node routes each one to its branch.
 */
export const EMAIL_EVENTS: Record<EmailEventType, { webhookType: WebhookEventType; label: string; audience: "candidate" | "hr" | "candidate+interviewer" }> = {
  application_submitted: { webhookType: "application_submitted", label: "Application confirmation", audience: "candidate" },
  resume_processed: { webhookType: "resume_processed", label: "Resume processing", audience: "candidate" },
  screening_completed: { webhookType: "screening_completed", label: "AI screening completed (HR)", audience: "hr" },
  application_shortlisted: { webhookType: "candidate_shortlisted", label: "Shortlisted", audience: "candidate" },
  application_rejected: { webhookType: "candidate_rejected", label: "Rejected", audience: "candidate" },
  interview_scheduled: { webhookType: "interview_scheduled", label: "Interview scheduled", audience: "candidate+interviewer" },
  interview_rescheduled: { webhookType: "interview_rescheduled", label: "Interview rescheduled", audience: "candidate+interviewer" },
  candidate_selected: { webhookType: "candidate_selected", label: "Final selection", audience: "candidate" },
};

export const WEBHOOK_EVENT_TYPES = [
  "application_submitted",
  "resume_processed",
  "screening_completed",
  "candidate_shortlisted",
  "candidate_rejected",
  "interview_scheduled",
  "interview_rescheduled",
  "candidate_selected",
] as const;
export type WebhookEventType = (typeof WEBHOOK_EVENT_TYPES)[number];

const iso = z.string().min(10);
const text = z.string().max(4000);
const opt = <T extends z.ZodType>(s: T) => s.nullish();

const application = z.object({ application_id: z.uuid(), candidate_name: text.min(1), job_title: text.min(1), department: opt(text), applied_at: opt(iso) });
const interview = z.object({
  interview_id: z.uuid(),
  application_id: opt(z.uuid()),
  candidate_name: text.min(1),
  job_title: text.min(1),
  round_name: text.min(1),
  round_number: opt(z.union([z.number(), z.string()])),
  interview_type: z.string().min(1),
  starts_at: iso,
  ends_at: iso,
  timezone: z.string().min(1).max(64),
  meeting_link: opt(z.string().max(500)),
  location: opt(z.string().max(300)),
  instructions: opt(text),
  interviewers: z.array(z.string()).default([]),
});

/** Stored payload shape per event (as written by the 0007 triggers). Checked before sending. */
export const PAYLOAD_SCHEMAS: Record<EmailEventType, z.ZodType> = {
  application_submitted: application,
  application_shortlisted: application,
  application_rejected: application,
  candidate_selected: application,
  resume_processed: z.object({
    candidate_name: text.min(1),
    processing_status: z.enum(["completed", "review_required", "failed"]),
    resume_file_name: opt(text),
    job_title: opt(text),
  }),
  screening_completed: z.object({
    screening_id: z.uuid(),
    candidate_name: text.min(1),
    job_title: text.min(1),
    overall_match_score: opt(z.union([z.number(), z.string()])),
    recommendation: opt(z.string()),
    completed_at: opt(iso),
  }),
  interview_scheduled: interview,
  interview_rescheduled: interview.extend({
    previous: opt(z.object({ starts_at: opt(iso), ends_at: opt(iso), timezone: opt(z.string()), meeting_link: opt(z.string()), location: opt(z.string()) })),
  }),
};

/* ---------------------------------------------- what is sent to n8n */

const cell = z.union([z.string().max(2000), z.number()]).nullable();

/** Facts for Google Sheets. Only fields needed for HR records; never resume contents or HR notes. */
export const recordSchema = z.object({
  candidate_id: z.uuid().nullable(),
  candidate_name: z.string().min(1).max(160),
  candidate_email: z.email().nullable(),
  candidate_phone: cell,
  application_id: z.uuid().nullable(),
  job_title: cell,
  department: cell,
  application_date: cell,
  resume_file: cell,
  resume_status: cell,
  ai_score: z.number().min(0).max(100).nullable(),
  screening_status: cell,
  application_status: cell,
  final_decision: cell,
  selection_date: cell,
  interview: z
    .object({
      interview_id: z.uuid(),
      round: z.string().max(120),
      date: z.string().max(20),
      time: z.string().max(40),
      timezone: z.string().max(64),
      mode: z.string().max(40),
      location_or_link: cell,
      interviewers: z.string().max(1000),
      status: z.string().max(40),
    })
    .nullable(),
  updated_at: z.string().max(30),
});
export type EventRecord = z.infer<typeof recordSchema>;

export const webhookPayloadSchema = z.object({
  source: z.literal("hirewise"),
  event_id: z.uuid(),
  event_type: z.enum(WEBHOOK_EVENT_TYPES),
  attempt_token: z.uuid(),
  attempt: z.number().int().min(1),
  sent_at: z.string(),
  test_mode: z.boolean(),
  recipient_role: z.enum(["candidate", "hr", "interviewer"]),
  deliver_email: z.boolean(),
  sync_records: z.boolean(),
  email: z
    .object({
      to: z.email(),
      to_name: z.string().max(160),
      subject: z.string().min(1).max(200),
      html: z.string().min(1).max(200_000),
      sender_name: z.string().max(80),
      reply_to: z.email().nullable(),
      template: z.string().max(80),
    })
    .nullable(),
  record: recordSchema,
});
export type WebhookPayload = z.infer<typeof webhookPayloadSchema>;

/** What the workflow answers (Respond to Webhook node "Result"). */
export const workflowResultSchema = z.object({
  event_id: z.string(),
  duplicate: z.boolean().optional(),
  email: z.object({
    status: z.enum(["sent", "failed", "skipped"]),
    message_id: z.string().nullish(),
    error: z.string().nullish(),
    permanent: z.boolean().nullish(),
  }),
  sheets: z.object({
    status: z.enum(["synced", "failed", "skipped"]),
    error: z.string().nullish(),
  }),
});
export type WorkflowResult = z.infer<typeof workflowResultSchema>;
