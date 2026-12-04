import { z } from "zod";
import { EDUCATION_LEVELS, EXPERIENCE_TYPES } from "@/lib/candidates/types";

/*
 * Schemas for AI output. Each serves twice: converted to JSON Schema to
 * constrain Gemini's generation, and used with safeParse() to validate the
 * reply before anything is stored. Then sanitize*() normalises the content.
 */

const s = (max: number) => z.string().max(max);
const ns = (max: number) => z.string().max(max).nullable();
const list = (max: number, itemMax = 60) => z.array(z.string().max(itemMax)).max(max);

/* ---------- Resume parsing ---------- */

export const parsedResumeSchema = z.object({
  personal_information: z.object({
    full_name: ns(120),
    email: ns(254),
    phone: ns(40),
    location: ns(120),
    headline: ns(160),
    linkedin_url: ns(500),
    github_url: ns(500),
    portfolio_url: ns(500),
  }),
  professional_summary: ns(5000),
  career_objective: ns(2000),
  total_experience_years: z.number().min(0).max(60).nullable(),
  technical_skills: list(60),
  tools: list(40),
  soft_skills: list(30),
  languages: list(15),
  education: z
    .array(
      z.object({
        level: z.enum(EDUCATION_LEVELS).nullable(),
        degree: ns(150),
        institution: ns(150),
        field_of_study: ns(150),
        start_date: ns(20),
        end_date: ns(20),
        grade: ns(30),
      }),
    )
    .max(15),
  work_experience: z
    .array(
      z.object({
        job_title: ns(150),
        company_name: ns(150),
        employment_type: z.enum(EXPERIENCE_TYPES).nullable(),
        start_date: ns(20),
        end_date: ns(20),
        currently_working: z.boolean().nullable(),
        description: ns(3000),
        achievements: list(10, 400),
      }),
    )
    .max(25),
  projects: z
    .array(
      z.object({
        name: ns(150),
        description: ns(3000),
        technologies: list(20, 40),
        url: ns(500),
      }),
    )
    .max(20),
  certifications: z
    .array(
      z.object({
        name: ns(150),
        issuing_organization: ns(150),
        issue_date: ns(20),
        expiry_date: ns(20),
        credential_id: ns(120),
        credential_url: ns(500),
      }),
    )
    .max(20),
  achievements: list(20, 400),
  awards: list(20, 300),
  publications: list(20, 300),
  courses: list(20, 200),
});
export type ParsedResume = z.infer<typeof parsedResumeSchema>;

/* ---------- Job-match assessment (evidence only — no scores) ---------- */

const skillMatch = z.object({
  skill: s(60),
  status: z.enum(["present", "related", "absent"]),
  evidence: ns(300),
});

export const screeningAssessmentSchema = z.object({
  required_skills: z.array(skillMatch).max(30),
  optional_skills: z.array(skillMatch).max(30),
  experience: z.object({
    relevant_years: z.number().min(0).max(60).nullable(),
    relevance: z.enum(["high", "medium", "low", "none", "unknown"]),
    relevant_roles: z.array(z.object({ title: s(150), company: ns(150), reason: s(300) })).max(10),
    summary: s(800),
  }),
  education: z.object({
    requirement_met: z.enum(["yes", "partial", "no", "unknown", "not_required"]),
    candidate_education: ns(300),
    summary: s(600),
  }),
  projects: z.object({
    items: z
      .array(
        z.object({
          name: s(150),
          relevance: z.enum(["high", "medium", "low", "none"]),
          technologies: list(15, 40),
          reason: s(300),
        }),
      )
      .max(10),
    summary: s(600),
  }),
  strengths: list(8, 300),
  verification_points: list(8, 300),
});
export type ScreeningAssessment = z.infer<typeof screeningAssessmentSchema>;

/* ---------- JSON Schema for Gemini ---------- */

/**
 * Zod → JSON Schema for Gemini's constrained decoding.
 *
 * Keeps every field, type, enum, required key and nullability. Size and range
 * limits (maxLength, maxItems, minimum, …) are NOT sent as constraints: Gemini
 * compiles each into decoding states and rejects schemas like these with
 * "too many states for serving". They are passed as plain-text hints in
 * `description` instead, and the reply is still validated against the full
 * Zod schema (every limit enforced) before anything is stored.
 */
export function toGeminiSchema(schema: z.ZodType): unknown {
  const json = z.toJSONSchema(schema, { target: "draft-2020-12" });
  return strip(json);
}

const DROPPED_KEYWORDS = new Set(["$schema", "additionalProperties", "pattern", "format"]);
const LIMIT_HINTS: Record<string, (v: unknown) => string> = {
  maxLength: (v) => `at most ${v} characters`,
  minLength: (v) => `at least ${v} characters`,
  maxItems: (v) => `at most ${v} items`,
  minItems: (v) => `at least ${v} items`,
  minimum: (v) => `minimum ${v}`,
  maximum: (v) => `maximum ${v}`,
  exclusiveMinimum: (v) => `greater than ${v}`,
  exclusiveMaximum: (v) => `less than ${v}`,
};

function strip(node: unknown): unknown {
  if (Array.isArray(node)) return node.map(strip);
  if (node && typeof node === "object") {
    const out: Record<string, unknown> = {};
    const hints: string[] = [];
    for (const [k, v] of Object.entries(node)) {
      if (DROPPED_KEYWORDS.has(k)) continue;
      const hint = LIMIT_HINTS[k];
      if (hint) {
        hints.push(hint(v));
        continue;
      }
      out[k] = strip(v);
    }
    if (hints.length) out.description = [out.description, hints.join(", ")].filter(Boolean).join("; ");
    return out;
  }
  return node;
}

/* ---------- Sanitising ---------- */

// Control characters (except tab/newline) are stripped from every string.
const CONTROL = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g;

export function cleanText(v: string | null | undefined): string | null {
  if (v === null || v === undefined) return null;
  const t = v.replace(CONTROL, "").trim();
  return t.length ? t : null;
}

export function uniqueStrings(values: string[], max: number): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of values) {
    const v = cleanText(raw)?.replace(/\s+/g, " ");
    if (!v) continue;
    const key = v.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(v);
    if (out.length >= max) break;
  }
  return out;
}

/** "2021", "2021-05", "2021-05-17" → YYYY-MM-DD (first of month/year); else null. */
export function normaliseDate(v: string | null): string | null {
  const t = cleanText(v);
  if (!t) return null;
  const m = /^(\d{4})(?:-(\d{2}))?(?:-(\d{2}))?$/.exec(t);
  if (!m) return null;
  const [, y, mo = "01", d = "01"] = m;
  const iso = `${y}-${mo}-${d}`;
  const date = new Date(`${iso}T00:00:00Z`);
  if (Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== iso) return null;
  if (Number(y) < 1950 || iso > new Date().toISOString().slice(0, 10)) return null;
  return iso;
}

/** Like normaliseDate but allows future dates (certification expiry). */
export function normaliseAnyDate(v: string | null): string | null {
  const t = cleanText(v);
  if (!t) return null;
  const m = /^(\d{4})(?:-(\d{2}))?(?:-(\d{2}))?$/.exec(t);
  if (!m) return null;
  const [, y, mo = "01", d = "01"] = m;
  const iso = `${y}-${mo}-${d}`;
  const date = new Date(`${iso}T00:00:00Z`);
  if (Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== iso || Number(y) < 1950 || Number(y) > 2100) return null;
  return iso;
}

export function safeUrl(v: string | null): string | null {
  const t = cleanText(v);
  return t && /^https?:\/\/[^\s]+\.[^\s]+$/i.test(t) ? t.slice(0, 500) : null;
}

export function sanitizeParsedResume(p: ParsedResume): ParsedResume {
  const pi = p.personal_information;
  return {
    personal_information: {
      full_name: cleanText(pi.full_name),
      email: cleanText(pi.email)?.toLowerCase() ?? null,
      phone: cleanText(pi.phone),
      location: cleanText(pi.location),
      headline: cleanText(pi.headline),
      linkedin_url: safeUrl(pi.linkedin_url ?? null),
      github_url: safeUrl(pi.github_url ?? null),
      portfolio_url: safeUrl(pi.portfolio_url ?? null),
    },
    professional_summary: cleanText(p.professional_summary),
    career_objective: cleanText(p.career_objective),
    total_experience_years: p.total_experience_years === null ? null : Math.round(p.total_experience_years * 10) / 10,
    technical_skills: uniqueStrings(p.technical_skills, 60),
    tools: uniqueStrings(p.tools ?? [], 40),
    soft_skills: uniqueStrings(p.soft_skills, 30),
    languages: uniqueStrings(p.languages ?? [], 15),
    education: p.education
      .map((e) => ({
        level: e.level,
        degree: cleanText(e.degree),
        institution: cleanText(e.institution),
        field_of_study: cleanText(e.field_of_study),
        start_date: normaliseDate(e.start_date),
        end_date: normaliseDate(e.end_date),
        grade: cleanText(e.grade),
      }))
      .filter((e) => e.degree || e.institution),
    work_experience: p.work_experience
      .map((w) => ({
        job_title: cleanText(w.job_title),
        company_name: cleanText(w.company_name),
        employment_type: w.employment_type,
        start_date: normaliseDate(w.start_date),
        end_date: w.currently_working ? null : normaliseDate(w.end_date),
        currently_working: w.currently_working,
        description: cleanText(w.description),
        achievements: uniqueStrings(w.achievements ?? [], 10),
      }))
      .filter((w) => w.job_title || w.company_name),
    projects: p.projects
      .map((pr) => ({
        name: cleanText(pr.name),
        description: cleanText(pr.description),
        technologies: uniqueStrings(pr.technologies, 20),
        url: safeUrl(pr.url),
      }))
      .filter((pr) => pr.name),
    certifications: p.certifications
      .map((c) => ({
        name: cleanText(c.name),
        issuing_organization: cleanText(c.issuing_organization),
        issue_date: normaliseDate(c.issue_date),
        expiry_date: normaliseAnyDate(c.expiry_date ?? null),
        credential_id: cleanText(c.credential_id ?? null)?.slice(0, 120) ?? null,
        credential_url: safeUrl(c.credential_url),
      }))
      .filter((c) => c.name),
    achievements: uniqueStrings(p.achievements, 20),
    awards: uniqueStrings(p.awards ?? [], 20),
    publications: uniqueStrings(p.publications ?? [], 20),
    courses: uniqueStrings(p.courses ?? [], 20),
  };
}

/** Stored extractions from before parse-v2 lack the newer fields; fill them so they validate. */
export function withParsedDefaults(raw: unknown): ParsedResume {
  const p = (raw ?? {}) as Partial<Omit<ParsedResume, "personal_information">> & { personal_information?: Partial<ParsedResume["personal_information"]> };
  const pi: Partial<ParsedResume["personal_information"]> = p.personal_information ?? {};
  return {
    personal_information: {
      full_name: pi.full_name ?? null,
      email: pi.email ?? null,
      phone: pi.phone ?? null,
      location: pi.location ?? null,
      headline: pi.headline ?? null,
      linkedin_url: pi.linkedin_url ?? null,
      github_url: pi.github_url ?? null,
      portfolio_url: pi.portfolio_url ?? null,
    },
    professional_summary: p.professional_summary ?? null,
    career_objective: p.career_objective ?? null,
    total_experience_years: p.total_experience_years ?? null,
    technical_skills: p.technical_skills ?? [],
    tools: p.tools ?? [],
    soft_skills: p.soft_skills ?? [],
    languages: p.languages ?? [],
    education: p.education ?? [],
    work_experience: (p.work_experience ?? []).map((w) => ({ ...w, achievements: w.achievements ?? [] })),
    projects: p.projects ?? [],
    certifications: (p.certifications ?? []).map((c) => ({ ...c, expiry_date: c.expiry_date ?? null, credential_id: c.credential_id ?? null })),
    achievements: p.achievements ?? [],
    awards: p.awards ?? [],
    publications: p.publications ?? [],
    courses: p.courses ?? [],
  };
}

export function sanitizeAssessment(a: ScreeningAssessment): ScreeningAssessment {
  const skill = (m: ScreeningAssessment["required_skills"][number]) => ({ ...m, skill: cleanText(m.skill) ?? "", evidence: cleanText(m.evidence) });
  return {
    required_skills: a.required_skills.map(skill).filter((m) => m.skill),
    optional_skills: a.optional_skills.map(skill).filter((m) => m.skill),
    experience: {
      ...a.experience,
      relevant_roles: a.experience.relevant_roles.map((r) => ({ title: cleanText(r.title) ?? "", company: cleanText(r.company), reason: cleanText(r.reason) ?? "" })).filter((r) => r.title),
      summary: cleanText(a.experience.summary) ?? "",
    },
    education: { ...a.education, candidate_education: cleanText(a.education.candidate_education), summary: cleanText(a.education.summary) ?? "" },
    projects: {
      items: a.projects.items.map((i) => ({ ...i, name: cleanText(i.name) ?? "", technologies: uniqueStrings(i.technologies, 15), reason: cleanText(i.reason) ?? "" })).filter((i) => i.name),
      summary: cleanText(a.projects.summary) ?? "",
    },
    strengths: uniqueStrings(a.strengths, 8),
    verification_points: uniqueStrings(a.verification_points, 8),
  };
}
