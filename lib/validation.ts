import { z } from "zod";
import { EMPLOYMENT_TYPES, INTERVIEW_MODES } from "@/lib/types";

/* Shared by client components (instant feedback) and route handlers (trust boundary). */

export const MAX_RESUME_BYTES = 5 * 1024 * 1024; // 5 MB — matches the storage bucket limit
export const MAX_SKILLS = 8;

export const applicationSchema = z.object({
  job_id: z.uuid({ error: "Select a job position" }),
  full_name: z
    .string()
    .trim()
    .min(2, { error: "Enter your full name" })
    .max(120, { error: "Name is too long" }),
  email: z
    .string()
    .trim()
    .toLowerCase()
    .pipe(z.email({ error: "Enter a valid email address" })),
  phone: z
    .string()
    .trim()
    .regex(/^\+?[0-9 ()-]{7,20}$/, { error: "Enter a valid phone number, e.g. +92 300 1234567" }),
});
export type ApplicationInput = z.infer<typeof applicationSchema>;

/** Returns an error message, or null when the file is an acceptable PDF. */
export function validateResumeFile(file: { name: string; type: string; size: number } | null): string | null {
  if (!file || file.size === 0) return "Attach your resume as a PDF";
  const looksLikePdf = file.type === "application/pdf" || file.name.toLowerCase().endsWith(".pdf");
  if (!looksLikePdf) return "Resume must be a PDF file";
  if (file.size > MAX_RESUME_BYTES) return "Resume must be 5 MB or smaller";
  return null;
}

export const duplicateCheckSchema = z.object({
  job_id: z.uuid(),
  email: z.string().trim().toLowerCase().pipe(z.email()),
});

export const decisionSchema = z
  .object({
    application_id: z.uuid(),
    decision: z.enum(["approve", "reject"]),
    slot_id: z.uuid().nullish(),
    mode: z.enum(INTERVIEW_MODES).default("online"),
    meeting_link: z
      .string()
      .trim()
      .max(500)
      .refine((v) => v === "" || /^https?:\/\//i.test(v), { error: "Meeting link must start with http(s)://" })
      .nullish(),
    notes: z.string().trim().max(1000).nullish(),
  })
  .refine((d) => !(d.decision === "reject" && d.slot_id), {
    error: "A rejected candidate cannot be scheduled",
    path: ["slot_id"],
  });
export type DecisionInput = z.infer<typeof decisionSchema>;

export const skillRuleSchema = z.object({
  skill_name: z.string().trim().min(1, { error: "Skill name is required" }).max(80),
  weightage: z.coerce
    .number({ error: "Weightage must be a number" })
    .gt(0, { error: "Weightage must be above 0" })
    .max(100, { error: "Weightage cannot exceed 100" }),
  is_mandatory: z.boolean().default(false),
});

export const jobSchema = z.object({
  title: z.string().trim().min(3, { error: "Title must be at least 3 characters" }).max(150),
  department_id: z.coerce.number().int().positive({ error: "Select a department" }),
  description: z.string().trim().max(5000).default(""),
  location: z.string().trim().max(120).default("Remote"),
  employment_type: z.enum(EMPLOYMENT_TYPES),
  min_passing_score: z.coerce
    .number()
    .min(0, { error: "Threshold must be 0–100" })
    .max(100, { error: "Threshold must be 0–100" }),
  skills: z
    .array(skillRuleSchema)
    .min(1, { error: "Add at least one skill" })
    .max(MAX_SKILLS, { error: `Up to ${MAX_SKILLS} skills` })
    .refine(
      (skills) => new Set(skills.map((s) => s.skill_name.toLowerCase())).size === skills.length,
      { error: "Each skill may appear only once" },
    )
    .refine((skills) => Math.abs(totalWeight(skills) - 100) < 0.001, {
      error: "Skill weightages must add up to exactly 100%",
    }),
});
export type JobInput = z.infer<typeof jobSchema>;

export function totalWeight(skills: { weightage: number }[]): number {
  return Math.round(skills.reduce((sum, s) => sum + (Number(s.weightage) || 0), 0) * 100) / 100;
}

export function fieldErrorsOf(error: z.ZodError): Record<string, string[] | undefined> {
  return z.flattenError(error).fieldErrors as Record<string, string[] | undefined>;
}
