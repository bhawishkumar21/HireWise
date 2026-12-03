import { z } from "zod";
import { APPLICATION_STATUS_ORDER } from "@/lib/labels";
import { APPLICATION_STATUSES, type ApplicationStatus } from "@/lib/types";

/*
 * Pipeline stage rules shared by the board, dialogs and API. The database
 * function change_application_status() enforces the same rules; these exist so
 * the UI can ask for the right confirmation before calling it.
 */

export const PIPELINE_STAGES = APPLICATION_STATUS_ORDER;

/** Closing decisions: leaving them requires an explicit override + note. */
export const CLOSED_STATUSES: ApplicationStatus[] = ["selected", "rejected"];

export const REJECTION_CATEGORIES = [
  "skills_mismatch",
  "insufficient_experience",
  "education_not_met",
  "requirements_mismatch",
  "other",
] as const;
export type RejectionCategory = (typeof REJECTION_CATEGORIES)[number];

export const REJECTION_LABEL: Record<RejectionCategory, string> = {
  skills_mismatch: "Skills mismatch",
  insufficient_experience: "Insufficient experience",
  education_not_met: "Education requirements not met",
  requirements_mismatch: "Job requirements mismatch",
  other: "Other",
};

export type TransitionKind = "move" | "reject" | "select" | "reopen";

/** What confirmation a move needs. Reopening wins over reject/select. */
export function transitionKind(from: ApplicationStatus, to: ApplicationStatus): TransitionKind {
  if (CLOSED_STATUSES.includes(from)) return "reopen";
  if (to === "rejected") return "reject";
  if (to === "selected") return "select";
  return "move";
}

export const statusChangeSchema = z
  .object({
    status: z.enum(APPLICATION_STATUSES, { error: "Choose a valid stage" }),
    note: z.string().trim().max(2000, { error: "Notes must be 2,000 characters or fewer" }).optional(),
    override: z.boolean().default(false),
    rejection: z
      .object({
        category: z.enum(REJECTION_CATEGORIES, { error: "Choose a rejection category" }),
        reason: z
          .string()
          .trim()
          .min(10, { error: "Explain the rejection (at least 10 characters)" })
          .max(2000, { error: "Keep the explanation under 2,000 characters" }),
      })
      .optional(),
  })
  .superRefine((v, ctx) => {
    if (v.status === "rejected" && !v.rejection) ctx.addIssue({ code: "custom", path: ["rejection"], message: "A rejection needs a category and an explanation" });
  });
export type StatusChangeInput = z.infer<typeof statusChangeSchema>;

export const noteSchema = z.object({
  content: z.string().trim().min(1, { error: "Write a note" }).max(5000, { error: "Notes must be 5,000 characters or fewer" }),
});

export const assignSchema = z.object({ assigned_to: z.uuid().nullable() });

export const applySchema = z.object({
  job_id: z.uuid({ error: "Choose a job" }),
  resume_id: z.uuid({ error: "Choose a resume" }),
});
