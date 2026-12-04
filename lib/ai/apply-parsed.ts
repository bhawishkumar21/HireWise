import {
  certificationSchema,
  educationSchema,
  experienceSchema,
  personalInfoSchema,
  projectSchema,
  skillSchema,
  summarySchema,
} from "@/lib/candidates/validation";
import type { ParsedResume } from "./schemas";

/*
 * Converts HR-approved parsed data into rows for the Phase 3 profile tables.
 * Every row is validated with the SAME schemas the profile editor uses, so
 * nothing reaches the database that a human couldn't have typed in. Items
 * that don't fit are reported as skipped instead of being guessed.
 * Client-safe: the review screen shows the skipped items before applying.
 */

export const APPLY_SECTIONS = ["personal", "summary", "skills", "education", "experience", "projects", "certifications"] as const;
export type ApplySection = (typeof APPLY_SECTIONS)[number];

export interface SkippedItem {
  section: ApplySection;
  label: string;
  reason: string;
}

export interface ApplyRows {
  personal?: Record<string, unknown>;
  summary?: Record<string, unknown>;
  skills?: Record<string, unknown>[];
  education?: Record<string, unknown>[];
  experience?: Record<string, unknown>[];
  projects?: Record<string, unknown>[];
  certifications?: Record<string, unknown>[];
}

/** Responsibilities, then the role's achievements as a bullet list (the profile has one description field). */
export function withAchievements(description: string | null, achievements: string[]): string {
  const parts = [description?.trim() || null, achievements.length ? `Achievements:\n${achievements.map((a) => `• ${a}`).join("\n")}` : null];
  return parts.filter(Boolean).join("\n\n");
}

const firstIssue =(e: { issues: { message: string }[] }) => e.issues[0]?.message ?? "Invalid value";

export function buildApplyRows(data: ParsedResume, sections: ApplySection[], fallbackName: string): { rows: ApplyRows; skipped: SkippedItem[] } {
  const rows: ApplyRows = {};
  const skipped: SkippedItem[] = [];
  const want = new Set(sections);

  if (want.has("personal")) {
    const pi = data.personal_information;
    const candidate = {
      full_name: pi.full_name ?? fallbackName,
      phone: pi.phone ?? "",
      location: pi.location ?? "",
      professional_headline: pi.headline ?? "",
      linkedin_url: pi.linkedin_url ?? "",
      github_url: pi.github_url ?? "",
      portfolio_url: pi.portfolio_url ?? "",
    };
    const links = (out: Record<string, unknown>, d: { linkedin_url?: string | null; github_url?: string | null; portfolio_url?: string | null }) => {
      if (pi.linkedin_url && d.linkedin_url) out.linkedin_url = d.linkedin_url;
      if (pi.github_url && d.github_url) out.github_url = d.github_url;
      if (pi.portfolio_url && d.portfolio_url) out.portfolio_url = d.portfolio_url;
    };
    const parsed = personalInfoSchema.safeParse(candidate);
    if (parsed.success) {
      // Only send fields the resume actually provided; others keep their current value.
      const out: Record<string, unknown> = {};
      if (pi.full_name) out.full_name = parsed.data.full_name;
      if (pi.phone) out.phone = parsed.data.phone;
      if (pi.location) out.location = parsed.data.location;
      if (pi.headline) out.professional_headline = parsed.data.professional_headline;
      links(out, parsed.data);
      rows.personal = out;
    } else {
      // Retry without the phone (the most common formatting problem).
      const retry = personalInfoSchema.safeParse({ ...candidate, phone: "" });
      skipped.push({ section: "personal", label: "Phone number", reason: firstIssue(parsed.error) });
      if (retry.success) {
        const out: Record<string, unknown> = {};
        if (pi.full_name) out.full_name = retry.data.full_name;
        if (pi.location) out.location = retry.data.location;
        if (pi.headline) out.professional_headline = retry.data.professional_headline;
        links(out, retry.data);
        rows.personal = out;
      }
    }
  }

  if (want.has("summary")) {
    const parsed = summarySchema.safeParse({ professional_summary: data.professional_summary ?? "", career_objective: data.career_objective ?? "" });
    if (parsed.success) {
      const out: Record<string, unknown> = {};
      if (data.professional_summary) out.professional_summary = parsed.data.professional_summary;
      if (data.career_objective) out.career_objective = parsed.data.career_objective;
      rows.summary = out;
    } else skipped.push({ section: "summary", label: "Summary", reason: firstIssue(parsed.error) });
  }

  if (want.has("skills")) {
    rows.skills = [];
    for (const [list, category] of [
      [data.technical_skills, "technical"],
      [data.tools ?? [], "tool"],
      [data.soft_skills, "soft"],
      [data.languages ?? [], "language"],
    ] as const) {
      for (const name of list) {
        const parsed = skillSchema.safeParse({ skill_name: name, category });
        if (parsed.success) rows.skills.push(parsed.data);
        else skipped.push({ section: "skills", label: name, reason: firstIssue(parsed.error) });
      }
    }
  }

  if (want.has("education")) {
    rows.education = [];
    for (const e of data.education) {
      const label = [e.degree, e.institution].filter(Boolean).join(" · ") || "Education entry";
      const parsed = educationSchema.safeParse({
        level: e.level ?? "other",
        degree: e.degree ?? "",
        institution: e.institution ?? "",
        field_of_study: e.field_of_study ?? "",
        start_date: e.start_date,
        end_date: e.end_date,
        grade: e.grade ?? "",
      });
      if (parsed.success) rows.education.push(parsed.data);
      else skipped.push({ section: "education", label, reason: firstIssue(parsed.error) });
    }
  }

  if (want.has("experience")) {
    rows.experience = [];
    for (const w of data.work_experience) {
      const label = [w.job_title, w.company_name].filter(Boolean).join(" · ") || "Role";
      const parsed = experienceSchema.safeParse({
        company_name: w.company_name ?? "",
        job_title: w.job_title ?? "",
        employment_type: w.employment_type ?? "Full-time",
        start_date: w.start_date ?? "",
        end_date: w.end_date,
        currently_working: Boolean(w.currently_working),
        description: withAchievements(w.description, w.achievements ?? []),
      });
      if (parsed.success) rows.experience.push(parsed.data);
      else skipped.push({ section: "experience", label, reason: firstIssue(parsed.error) });
    }
  }

  if (want.has("projects")) {
    rows.projects = [];
    for (const p of data.projects) {
      const parsed = projectSchema.safeParse({ project_name: p.name ?? "", description: p.description ?? "", technologies: p.technologies, project_url: p.url ?? "" });
      if (parsed.success) rows.projects.push(parsed.data);
      else skipped.push({ section: "projects", label: p.name ?? "Project", reason: firstIssue(parsed.error) });
    }
  }

  if (want.has("certifications")) {
    rows.certifications = [];
    for (const c of data.certifications) {
      const parsed = certificationSchema.safeParse({
        certification_name: c.name ?? "",
        issuing_organization: c.issuing_organization ?? "",
        issue_date: c.issue_date,
        expiry_date: c.expiry_date ?? null,
        credential_id: c.credential_id ?? "",
        credential_url: c.credential_url ?? "",
      });
      if (parsed.success) rows.certifications.push(parsed.data);
      else skipped.push({ section: "certifications", label: c.name ?? "Certification", reason: firstIssue(parsed.error) });
    }
  }

  return { rows, skipped };
}
