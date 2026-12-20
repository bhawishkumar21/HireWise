import { z } from "zod";
import type { ParsedResume } from "./schemas";
import type { CriterionKey, CriterionResult, Recommendation, SkillResult } from "./scoring";

/*
 * Candidate resume analysis: AI output schemas (validated before anything is
 * stored), the fixed quality-score rules, and the shapes stored in
 * resume_analyses. Client-safe (no server imports) so the report UI can use
 * the same types and labels.
 */

export const ANALYSIS_VERSION = "analysis-v1";

const s = (max: number) => z.string().max(max);
const ns = (max: number) => z.string().max(max).nullable();
const list = (max: number, itemMax = 300) => z.array(z.string().max(itemMax)).max(max);

/* ---------- Resume quality ---------- */

export const QUALITY_AREAS = ["clarity", "structure", "summary", "skills", "experience", "achievements", "formatting", "ats"] as const;
export type QualityArea = (typeof QUALITY_AREAS)[number];

/** Fixed weights for the overall quality score (sum 100). Documented in the UI. */
export const QUALITY_WEIGHTS: Record<QualityArea, number> = {
  clarity: 15,
  structure: 10,
  summary: 10,
  skills: 15,
  experience: 20,
  achievements: 10,
  formatting: 10,
  ats: 10,
};

export const QUALITY_LABEL: Record<QualityArea, string> = {
  clarity: "Content clarity",
  structure: "Structure & organisation",
  summary: "Professional summary",
  skills: "Skills presentation",
  experience: "Work experience descriptions",
  achievements: "Achievement descriptions",
  formatting: "Formatting & readability",
  ats: "ATS compatibility",
};

const SUGGESTION_AREAS = ["summary", "experience", "skills", "achievements", "projects", "education", "formatting", "ats", "structure", "other"] as const;

export const qualityAssessmentSchema = z.object({
  document_readability: z.enum(["text", "image_only", "mixed", "unclear"]),
  areas: z
    .array(
      z.object({
        area: z.enum(QUALITY_AREAS),
        // null: the area can't be judged from this document (e.g. no work history yet).
        score: z.number().int().min(0).max(100).nullable(),
        explanation: s(600),
      }),
    )
    .max(8),
  strengths: list(8),
  weaknesses: list(8),
  ats_indicators: z
    .array(z.object({ indicator: s(120), status: z.enum(["good", "warning", "issue"]), detail: s(400) }))
    .max(10),
  suggestions: z
    .array(
      z.object({
        priority: z.enum(["high", "medium", "optional"]),
        area: z.enum(SUGGESTION_AREAS),
        title: s(140),
        what: s(500),
        why: s(600),
        how: s(800),
        // Rewritten wording built only from facts already in the resume; null when no rewrite applies.
        example: ns(900),
        // The original resume wording the example rewrites, if any.
        original: ns(600),
      }),
    )
    .max(14),
});
export type QualityAssessment = z.infer<typeof qualityAssessmentSchema>;

export interface QualityAreaResult {
  area: QualityArea;
  label: string;
  weight: number;
  score: number | null;
  explanation: string;
}

export interface QualityReport {
  overall: number;
  /** Share of the quality weight that could be judged (0–100). */
  coverage: number;
  document_readability: QualityAssessment["document_readability"];
  source_format: "pdf" | "docx";
  areas: QualityAreaResult[];
  strengths: string[];
  weaknesses: string[];
  ats_indicators: QualityAssessment["ats_indicators"];
  suggestions: QualityAssessment["suggestions"];
}

const round1 = (n: number) => Math.round(n * 10) / 10;

/** Deterministic overall: weighted average of the areas that could be judged. */
export function scoreQuality(a: QualityAssessment, sourceFormat: "pdf" | "docx"): QualityReport {
  const byArea = new Map(a.areas.map((x) => [x.area, x]));
  const areas: QualityAreaResult[] = QUALITY_AREAS.map((k) => {
    const x = byArea.get(k);
    return { area: k, label: QUALITY_LABEL[k], weight: QUALITY_WEIGHTS[k], score: x?.score ?? null, explanation: x?.explanation || "This area could not be assessed from the document." };
  });
  const judged = areas.filter((x) => x.score !== null);
  const judgedWeight = judged.reduce((n, x) => n + x.weight, 0);
  if (judgedWeight === 0) throw new Error("no_quality_areas");
  const overall = round1(judged.reduce((n, x) => n + x.score! * x.weight, 0) / judgedWeight);
  const order = { high: 0, medium: 1, optional: 2 } as const;
  return {
    overall,
    coverage: round1(judgedWeight),
    document_readability: a.document_readability,
    source_format: sourceFormat,
    areas,
    strengths: a.strengths,
    weaknesses: a.weaknesses,
    ats_indicators: a.ats_indicators,
    suggestions: [...a.suggestions].sort((x, y) => order[x.priority] - order[y.priority]),
  };
}

/* ---------- Job matching (evidence per job; scores computed by scoreScreening) ---------- */

const skillMatch = z.object({ skill: s(60), status: z.enum(["present", "related", "absent"]), evidence: ns(300) });

export const matchBatchSchema = z.object({
  jobs: z
    .array(
      z.object({
        job_ref: s(12),
        required_skills: z.array(skillMatch).max(30),
        optional_skills: z.array(skillMatch).max(30),
        experience: z.object({
          relevant_years: z.number().min(0).max(60).nullable(),
          relevance: z.enum(["high", "medium", "low", "none", "unknown"]),
          summary: s(500),
        }),
        education: z.object({
          requirement_met: z.enum(["yes", "partial", "no", "unknown", "not_required"]),
          summary: s(400),
        }),
        projects: z.object({
          items: z.array(z.object({ name: s(150), relevance: z.enum(["high", "medium", "low", "none"]), reason: s(300) })).max(6),
          summary: s(400),
        }),
        fit_summary: s(500),
      }),
    )
    .max(15),
});
export type MatchBatch = z.infer<typeof matchBatchSchema>;

export interface JobMatch {
  job_id: string;
  title: string;
  company: string;
  department: string | null;
  location: string;
  employment_type: string;
  workplace_type: string;
  summary: string;
  required_skills: string[];
  optional_skills: string[];
  minimum_experience: number;
  education_requirements: string;
  overall: number;
  coverage: number;
  recommendation: Recommendation;
  recommendation_reason: string;
  criteria: Record<CriterionKey, CriterionResult>;
  skills: SkillResult[];
  experience_summary: string;
  education_summary: string;
  education_requirement_met: MatchBatch["jobs"][number]["education"]["requirement_met"];
  fit_summary: string;
}

/** Candidate-facing wording for the shared match bands (never a hiring decision). */
export const MATCH_LABEL: Record<Recommendation, string> = {
  strong_match: "Strong match",
  potential_match: "Worth considering",
  low_match: "Limited match",
};

/* ---------- Stored row ---------- */

export type AnalysisStatus = "processing" | "completed" | "failed";
export type MatchStatus = "completed" | "failed" | "no_jobs";

export interface ResumeAnalysisRow {
  analysis_id: string;
  resume_id: string | null;
  resume_file_name: string;
  status: AnalysisStatus;
  overall_score: number | null;
  extracted: ParsedResume | null;
  quality: QualityReport | null;
  match_status: MatchStatus | null;
  matches: JobMatch[] | null;
  match_error: string | null;
  jobs_compared: number | null;
  jobs_available: number | null;
  jobs_fingerprint: string | null;
  matched_at: string | null;
  error_code: string | null;
  error_message: string | null;
  created_at: string;
  completed_at: string | null;
}
