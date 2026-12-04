import { z } from "zod";
import { isRealDate } from "@/lib/validation";
import {
  CANDIDATE_STATUSES,
  EDUCATION_LEVELS,
  EXPERIENCE_TYPES,
  SKILL_CATEGORIES,
  type ListSection,
} from "./types";

/* Shared by the profile forms (instant feedback) and the API (trust boundary). */

const text = (max: number, label: string) =>
  z.string().trim().max(max, { error: `${label} must be ${max.toLocaleString("en")} characters or fewer` }).default("");

const required = (max: number, label: string) =>
  z
    .string({ error: `${label} is required` })
    .trim()
    .min(1, { error: `${label} is required` })
    .max(max, { error: `${label} must be ${max} characters or fewer` });

/** "" / null → null; otherwise a real YYYY-MM-DD date. */
const optionalDate = z.preprocess(
  (v) => (v === "" || v === null || v === undefined ? null : v),
  z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, { error: "Enter a valid date" })
    .refine(isRealDate, { error: "Enter a valid date" })
    .nullable(),
);

const requiredDate = (label: string) =>
  z
    .string({ error: `${label} is required` })
    .min(1, { error: `${label} is required` })
    .regex(/^\d{4}-\d{2}-\d{2}$/, { error: "Enter a valid date" })
    .refine(isRealDate, { error: "Enter a valid date" });

const optionalUrl = z.preprocess(
  (v) => (typeof v === "string" && v.trim() === "" ? null : v),
  z
    .string()
    .trim()
    .max(500, { error: "URL is too long" })
    .refine((v) => /^https?:\/\/[^\s]+\.[^\s]+/i.test(v), { error: "Enter a full URL starting with http:// or https://" })
    .nullable()
    .default(null),
);

const today = () => new Date().toISOString().slice(0, 10);

/** Profile link: "" → null; omitted → left unchanged (undefined). */
const linkUrl = (label: string) =>
  z.preprocess(
    (v) => (typeof v === "string" && v.trim() === "" ? null : v),
    z
      .string()
      .trim()
      .max(500, { error: `${label} is too long` })
      .refine((v) => /^https?:\/\/[^\s]+\.[^\s]+/i.test(v), { error: "Enter a full URL starting with https://" })
      .nullable()
      .optional(),
  );

/* ---------- Personal information & summary ---------- */

export const personalInfoSchema = z.object({
  full_name: z
    .string({ error: "Full name is required" })
    .trim()
    .min(2, { error: "Enter the full name" })
    .max(120, { error: "Name must be 120 characters or fewer" }),
  phone: z.preprocess(
    (v) => (typeof v === "string" && v.trim() === "" ? null : v),
    z
      .string()
      .trim()
      .regex(/^\+?[0-9 ()-]{7,20}$/, { error: "Enter a valid phone number, e.g. +92 300 1234567" })
      .nullable()
      .default(null),
  ),
  location: text(120, "Location"),
  professional_headline: text(160, "Headline"),
  linkedin_url: linkUrl("LinkedIn URL"),
  github_url: linkUrl("GitHub URL"),
  portfolio_url: linkUrl("Portfolio URL"),
});

/** HR may also set email (when not linked to an account) and status. */
export const hrPersonalInfoSchema = personalInfoSchema.extend({
  email: z.string().trim().toLowerCase().pipe(z.email({ error: "Enter a valid email address" })),
  status: z.enum(CANDIDATE_STATUSES, { error: "Choose a status" }),
});

export const summarySchema = z.object({
  professional_summary: text(5000, "About"),
  career_objective: text(2000, "Career objective"),
});

/** HR "create candidate" = personal info + summary. */
export const createCandidateSchema = hrPersonalInfoSchema.extend(summarySchema.shape);

/* ---------- List sections ---------- */

export const educationSchema = z
  .object({
    level: z.enum(EDUCATION_LEVELS, { error: "Choose an education level" }),
    degree: required(150, "Degree"),
    institution: required(150, "Institution"),
    field_of_study: text(150, "Field of study"),
    start_date: optionalDate,
    end_date: optionalDate,
    grade: text(30, "Grade"),
  })
  .refine((e) => !e.start_date || !e.end_date || e.end_date >= e.start_date, {
    path: ["end_date"],
    error: "End date cannot be before the start date",
  });

export const experienceSchema = z
  .object({
    company_name: required(150, "Company name"),
    job_title: required(150, "Job title"),
    employment_type: z.enum(EXPERIENCE_TYPES, { error: "Choose an employment type" }),
    start_date: requiredDate("Start date"),
    end_date: optionalDate,
    currently_working: z.boolean().default(false),
    description: text(5000, "Description"),
  })
  .superRefine((e, ctx) => {
    if (e.start_date > today()) ctx.addIssue({ code: "custom", path: ["start_date"], message: "Start date cannot be in the future" });
    if (e.currently_working) return;
    if (!e.end_date) ctx.addIssue({ code: "custom", path: ["end_date"], message: "Add an end date, or tick “I currently work here”" });
    else if (e.end_date < e.start_date) ctx.addIssue({ code: "custom", path: ["end_date"], message: "End date cannot be before the start date" });
  })
  // A current role never stores an end date (matches the DB constraint).
  .transform((e) => (e.currently_working ? { ...e, end_date: null } : e));

export const projectSchema = z.object({
  project_name: required(150, "Project name"),
  description: text(3000, "Description"),
  technologies: z
    .array(z.string().trim().min(1, { error: "Technologies cannot contain empty values" }).max(40, { error: "Each technology must be 40 characters or fewer" }))
    .max(20, { error: "Up to 20 technologies" })
    .default([]),
  project_url: optionalUrl,
});

export const certificationSchema = z
  .object({
    certification_name: required(150, "Certification name"),
    issuing_organization: required(150, "Issuing organization"),
    issue_date: optionalDate.refine((d) => !d || d <= today(), { error: "Issue date cannot be in the future" }),
    expiry_date: optionalDate.default(null),
    credential_id: z.preprocess((v) => (typeof v === "string" && v.trim() === "" ? null : v), z.string().trim().max(120, { error: "Credential ID must be 120 characters or fewer" }).nullable().default(null)),
    credential_url: optionalUrl,
  })
  .refine((c) => !c.issue_date || !c.expiry_date || c.expiry_date >= c.issue_date, { path: ["expiry_date"], error: "Expiry date cannot be before the issue date" });

export const skillSchema = z.object({
  skill_name: z
    .string({ error: "Enter a skill" })
    .trim()
    .min(1, { error: "Enter a skill" })
    .max(60, { error: "Skills must be 60 characters or fewer" }),
  category: z.enum(SKILL_CATEGORIES, { error: "Choose a category" }),
});

export const SECTION_SCHEMAS = {
  education: educationSchema,
  experience: experienceSchema,
  projects: projectSchema,
  certifications: certificationSchema,
  skills: skillSchema,
} as const satisfies Record<ListSection, z.ZodType>;

/* ---------- Auth ---------- */

export const signInSchema = z.object({
  email: z.string().trim().toLowerCase().pipe(z.email({ error: "Enter a valid email address" })),
  password: z.string().min(1, { error: "Enter your password" }),
});

export const signUpSchema = z.object({
  full_name: z.string().trim().min(2, { error: "Enter your full name" }).max(120, { error: "Name is too long" }),
  email: z.string().trim().toLowerCase().pipe(z.email({ error: "Enter a valid email address" })),
  password: z
    .string()
    .min(8, { error: "Use at least 8 characters" })
    .max(72, { error: "Use at most 72 characters" })
    .refine((p) => /[A-Za-z]/.test(p) && /\d/.test(p), { error: "Include at least one letter and one number" }),
});
