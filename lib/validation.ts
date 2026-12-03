import { z } from "zod";
import {
  EMPLOYMENT_TYPES,
  JOB_ACTIONS,
  JOB_VISIBILITIES,
  WORKPLACE_TYPES,
} from "@/lib/types";

/* Shared by client components (instant feedback) and route handlers (trust boundary). */

/* ---------- Jobs (Phase 2) ---------- */

export const MAX_SKILLS_PER_LIST = 30;

const optionalText = (max: number, label: string) =>
  z
    .string()
    .trim()
    .max(max, { error: `${label} must be ${max.toLocaleString("en")} characters or fewer` })
    .default("");

const skillList = (label: string) =>
  z
    .array(
      z
        .string()
        .trim()
        .min(1, { error: `${label} cannot contain empty values` })
        .max(60, { error: "Each skill must be 60 characters or fewer" }),
    )
    .max(MAX_SKILLS_PER_LIST, { error: `Up to ${MAX_SKILLS_PER_LIST} skills` });

/** "" / null / undefined → null, anything else → number (NaN fails validation). */
const nullableNumber = (schema: z.ZodNumber) =>
  z.preprocess((v) => (v === "" || v === null || v === undefined ? null : Number(v)), schema.nullable());

const weight = (label: string) =>
  z.coerce
    .number({ error: `${label} weight must be a number` })
    .int({ error: "Use a whole number" })
    .min(0, { error: "Weights cannot be negative" })
    .max(100, { error: "Weights cannot exceed 100" });

export const WEIGHT_FIELDS = [
  "technical_skills_weight",
  "experience_weight",
  "education_weight",
  "projects_weight",
] as const;

const jobShape = z.object({
  title: z
    .string()
    .trim()
    .min(3, { error: "Job title must be at least 3 characters" })
    .max(150, { error: "Job title must be 150 characters or fewer" }),
  department_id: z.coerce
    .number({ error: "Select a department" })
    .int({ error: "Select a department" })
    .positive({ error: "Select a department" }),
  employment_type: z.enum(EMPLOYMENT_TYPES, { error: "Select an employment type" }),
  workplace_type: z.enum(WORKPLACE_TYPES, { error: "Select a workplace type" }),
  location: z
    .string()
    .trim()
    .min(1, { error: "Enter a job location" })
    .max(120, { error: "Location must be 120 characters or fewer" }),
  summary: z
    .string()
    .trim()
    .min(1, { error: "Write a short job summary" })
    .max(500, { error: "Summary must be 500 characters or fewer" }),
  description: z
    .string()
    .trim()
    .min(1, { error: "Job description is required" })
    .max(10000, { error: "Description must be 10,000 characters or fewer" }),
  responsibilities: optionalText(10000, "Responsibilities"),
  required_qualifications: optionalText(10000, "Required qualifications"),
  preferred_qualifications: optionalText(10000, "Preferred qualifications"),
  required_skills: skillList("Required skills").min(1, { error: "Add at least one required skill" }),
  optional_skills: skillList("Optional skills").default([]),
  minimum_experience: z.coerce
    .number({ error: "Minimum experience must be a number" })
    .min(0, { error: "Experience cannot be negative" })
    .max(50, { error: "Experience must be 50 years or less" }),
  maximum_experience: nullableNumber(
    z
      .number({ error: "Maximum experience must be a number" })
      .min(0, { error: "Experience cannot be negative" })
      .max(50, { error: "Experience must be 50 years or less" }),
  ),
  education_requirements: optionalText(2000, "Education requirements"),
  application_deadline: z.preprocess(
    (v) => (v === "" || v === null || v === undefined ? null : v),
    z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/, { error: "Enter a valid date" })
      .refine((v) => isRealDate(v), { error: "Enter a valid date" })
      .nullable(),
  ),
  vacancies: z.coerce
    .number({ error: "Vacancies must be a number" })
    .int({ error: "Vacancies must be a whole number" })
    .min(1, { error: "At least 1 vacancy" })
    .max(1000, { error: "At most 1,000 vacancies" }),
  visibility: z.enum(JOB_VISIBILITIES, { error: "Select a visibility" }),
  screening_criteria: optionalText(4000, "Screening criteria"),
  min_passing_score: z.coerce
    .number({ error: "Pass threshold must be a number" })
    .min(0, { error: "Pass threshold must be 0–100" })
    .max(100, { error: "Pass threshold must be 0–100" }),
  technical_skills_weight: weight("Technical skills"),
  experience_weight: weight("Experience"),
  education_weight: weight("Education"),
  projects_weight: weight("Projects"),
});

/** Cross-field rules shared by create and update. */
function jobRules(job: z.output<typeof jobShape>, ctx: z.RefinementCtx) {
  if (job.maximum_experience !== null && job.maximum_experience < job.minimum_experience) {
    ctx.addIssue({
      code: "custom",
      path: ["maximum_experience"],
      message: "Maximum experience cannot be less than minimum experience",
    });
  }

  const seen = new Set<string>();
  const dupes = new Set<string>();
  for (const s of [...job.required_skills, ...job.optional_skills]) {
    const key = s.toLowerCase();
    if (seen.has(key)) dupes.add(s);
    seen.add(key);
  }
  if (dupes.size > 0) {
    ctx.addIssue({
      code: "custom",
      path: ["optional_skills"],
      message: `Listed more than once: ${[...dupes].join(", ")}`,
    });
  }

  const total = WEIGHT_FIELDS.reduce((sum, f) => sum + job[f], 0);
  if (total !== 100) {
    ctx.addIssue({
      code: "custom",
      path: ["weights"],
      message: `Screening weights must add up to 100% (currently ${total}%)`,
    });
  }
}

export const createJobSchema = jobShape
  .extend({ status: z.enum(["draft", "published"], { error: "Choose draft or published" }) })
  .superRefine((job, ctx) => {
    jobRules(job, ctx);
    if (job.status === "published") checkDeadlineForPublish(job.application_deadline, ctx);
  });

export const updateJobSchema = jobShape.superRefine(jobRules);

export type CreateJobInput = z.output<typeof createJobSchema>;
export type UpdateJobInput = z.output<typeof updateJobSchema>;

export const jobActionSchema = z.object({
  action: z.enum(JOB_ACTIONS, { error: "Unknown action" }),
});

export function checkDeadlineForPublish(deadline: string | null, ctx: z.RefinementCtx) {
  if (deadline && deadline < todayUTC()) {
    ctx.addIssue({
      code: "custom",
      path: ["application_deadline"],
      message: "A published job needs a deadline that is today or later",
    });
  }
}

/** Today's date as YYYY-MM-DD in UTC (matches Postgres current_date on Supabase). */
export function todayUTC(): string {
  return new Date().toISOString().slice(0, 10);
}

export function isRealDate(v: string): boolean {
  const d = new Date(`${v}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === v;
}

export function fieldErrorsOf(error: z.ZodError): Record<string, string[] | undefined> {
  return z.flattenError(error).fieldErrors as Record<string, string[] | undefined>;
}
