import type { ParsedResume, ScreeningAssessment } from "./schemas";

/*
 * Deterministic, explainable scoring (screening-v1).
 *
 * Gemini supplies evidence; this module turns it into numbers with fixed,
 * documented rules. Nothing here calls the AI, so the same evidence always
 * produces the same score, and every number has a written explanation.
 */

export type CriterionKey = "technical" | "experience" | "education" | "projects";

export interface JobScreeningConfig {
  job_id: string;
  title: string;
  summary: string;
  description: string;
  responsibilities: string;
  required_qualifications: string;
  preferred_qualifications: string;
  required_skills: string[];
  optional_skills: string[];
  minimum_experience: number;
  maximum_experience: number | null;
  education_requirements: string;
  screening_criteria: string;
  min_passing_score: number;
  weights: Record<CriterionKey, number>;
  updated_at: string;
}

export interface CriterionResult {
  key: CriterionKey;
  label: string;
  weight: number;
  /** 0–100, or null when the evidence doesn't allow an assessment. */
  score: number | null;
  /** Points contributed to the overall score after re-weighting. */
  contribution: number | null;
  status: "assessed" | "unavailable" | "not_applicable";
  explanation: string;
}

export interface SkillResult {
  skill: string;
  required: boolean;
  status: "present" | "related" | "absent";
  evidence: string | null;
  source: "ai" | "resume_skills" | "not_assessed";
}

export type Recommendation = "strong_match" | "potential_match" | "low_match";

export interface ScoreResult {
  overall: number;
  coverage: number;
  criteria: Record<CriterionKey, CriterionResult>;
  skills: SkillResult[];
  matchingSkills: SkillResult[];
  missingRequiredSkills: SkillResult[];
  recommendation: Recommendation;
  recommendationReason: string;
  meetsPassThreshold: boolean;
}

export const CRITERION_LABEL: Record<CriterionKey, string> = {
  technical: "Technical skills",
  experience: "Experience",
  education: "Education",
  projects: "Projects / relevance",
};

/** Recommendation thresholds (documented in the UI and the report). */
export const RULES = {
  strong: { minScore: 75, minCoverage: 70, maxMissingRequired: 0 },
  potential: { minScore: 50 },
} as const;

const SKILL_VALUE = { present: 1, related: 0.5, absent: 0 } as const;
const RELEVANCE_FACTOR = { high: 1, medium: 0.75, low: 0.4, none: 0.1 } as const;
const PROJECT_VALUE = { high: 100, medium: 70, low: 35, none: 10 } as const;
const EDUCATION_VALUE = { yes: 100, partial: 60, no: 20 } as const;

export class ConfigurationError extends Error {}

/** Job weights must exist, be whole numbers 0–100, and total exactly 100. */
export function validateWeights(w: Partial<Record<CriterionKey, number | null>>): string | null {
  const keys: CriterionKey[] = ["technical", "experience", "education", "projects"];
  for (const k of keys) {
    const v = w[k];
    if (v === null || v === undefined || !Number.isInteger(v) || v < 0 || v > 100) {
      return `The ${CRITERION_LABEL[k].toLowerCase()} weight is missing or invalid for this job.`;
    }
  }
  const total = keys.reduce((s, k) => s + (w[k] as number), 0);
  if (total !== 100) return `This job's screening weights add up to ${total}%, not 100%.`;
  return null;
}

const round1 = (n: number) => Math.round(n * 10) / 10;
const norm = (s: string) => s.trim().toLowerCase();

/** Reconciles AI skill evidence with the job's skill lists and the parsed resume. */
export function reconcileSkills(job: JobScreeningConfig, a: ScreeningAssessment, parsed: ParsedResume): SkillResult[] {
  const resumeSkills = new Set([...parsed.technical_skills, ...parsed.soft_skills].map(norm));
  const fromAi = new Map<string, ScreeningAssessment["required_skills"][number]>();
  for (const m of [...a.required_skills, ...a.optional_skills]) fromAi.set(norm(m.skill), m);

  const one = (skill: string, required: boolean): SkillResult => {
    const ai = fromAi.get(norm(skill));
    const listed = resumeSkills.has(norm(skill));
    if (ai) {
      // The resume's own skill list is hard evidence: never report a listed skill as absent.
      if (ai.status === "absent" && listed) return { skill, required, status: "present", evidence: "Listed in the resume's skills", source: "resume_skills" };
      return { skill, required, status: ai.status, evidence: ai.evidence, source: "ai" };
    }
    return listed
      ? { skill, required, status: "present", evidence: "Listed in the resume's skills", source: "resume_skills" }
      : { skill, required, status: "absent", evidence: null, source: "not_assessed" };
  };

  return [...job.required_skills.map((s) => one(s, true)), ...job.optional_skills.map((s) => one(s, false))];
}

export function scoreScreening(job: JobScreeningConfig, a: ScreeningAssessment, parsed: ParsedResume): ScoreResult {
  const problem = validateWeights(job.weights);
  if (problem) throw new ConfigurationError(problem);

  const skills = reconcileSkills(job, a, parsed);
  const required = skills.filter((s) => s.required);
  const optional = skills.filter((s) => !s.required);
  const avg = (xs: SkillResult[]) => xs.reduce((sum, x) => sum + SKILL_VALUE[x.status], 0) / xs.length;

  /* --- Technical skills --- */
  let technical: Omit<CriterionResult, "contribution" | "weight">;
  if (skills.length === 0) {
    technical = { key: "technical", label: CRITERION_LABEL.technical, score: null, status: "not_applicable", explanation: "The job lists no required or optional skills." };
  } else {
    const req = required.length ? avg(required) : null;
    const opt = optional.length ? avg(optional) : null;
    const value = req !== null && opt !== null ? 0.75 * req + 0.25 * opt : (req ?? opt)!;
    const present = (xs: SkillResult[]) => xs.filter((x) => x.status === "present").length;
    const related = (xs: SkillResult[]) => xs.filter((x) => x.status === "related").length;
    technical = {
      key: "technical",
      label: CRITERION_LABEL.technical,
      score: round1(value * 100),
      status: "assessed",
      explanation:
        `${present(required)}/${required.length} required skills evidenced` +
        (related(required) ? `, ${related(required)} related` : "") +
        (optional.length ? `; ${present(optional)}/${optional.length} optional` : "") +
        `. Present counts 1, related 0.5, absent 0; required skills weigh 75%${optional.length ? ", optional 25%" : ""}.`,
    };
  }

  /* --- Experience --- */
  let experience: Omit<CriterionResult, "contribution" | "weight">;
  const years = a.experience.relevant_years ?? parsed.total_experience_years;
  const rel = a.experience.relevance === "unknown" ? null : RELEVANCE_FACTOR[a.experience.relevance];
  if (parsed.work_experience.length === 0 && years === null) {
    experience = { key: "experience", label: CRITERION_LABEL.experience, score: null, status: "unavailable", explanation: "The resume lists no work history, so experience could not be assessed (not scored as zero)." };
  } else if (years === null && rel === null) {
    experience = { key: "experience", label: CRITERION_LABEL.experience, score: null, status: "unavailable", explanation: "Work history is present but neither duration nor relevance could be determined." };
  } else {
    const min = job.minimum_experience;
    const yearsComp = years === null ? null : min <= 0 ? 1 : Math.min(1, years / min);
    const value = yearsComp === null ? rel! : rel === null ? yearsComp : 0.6 * yearsComp + 0.4 * rel;
    experience = {
      key: "experience",
      label: CRITERION_LABEL.experience,
      score: round1(value * 100),
      status: "assessed",
      explanation:
        (years === null ? "Relevant years could not be determined; " : `${years} relevant year${years === 1 ? "" : "s"} vs ${min} required; `) +
        (rel === null ? "relevance unknown." : `relevance ${a.experience.relevance}.`) +
        (yearsComp !== null && rel !== null ? " Years count 60%, relevance 40%." : "") +
        " Exceeding the range is not penalised.",
    };
  }

  /* --- Education --- */
  let education: Omit<CriterionResult, "contribution" | "weight">;
  const met = a.education.requirement_met;
  if (!job.education_requirements.trim() || met === "not_required") {
    education = { key: "education", label: CRITERION_LABEL.education, score: null, status: "not_applicable", explanation: "The job has no education requirement, so this criterion is not applied." };
  } else if (met === "unknown") {
    education = { key: "education", label: CRITERION_LABEL.education, score: null, status: "unavailable", explanation: "The resume doesn't state education relevant to the requirement (not scored as zero)." };
  } else {
    education = {
      key: "education",
      label: CRITERION_LABEL.education,
      score: EDUCATION_VALUE[met],
      status: "assessed",
      explanation: `Requirement ${met === "yes" ? "appears satisfied" : met === "partial" ? "partially satisfied" : "not satisfied"} (yes 100, partial 60, no 20).`,
    };
  }

  /* --- Projects --- */
  let projects: Omit<CriterionResult, "contribution" | "weight">;
  const items = a.projects.items;
  if (parsed.projects.length === 0 && items.length === 0) {
    projects = { key: "projects", label: CRITERION_LABEL.projects, score: null, status: "unavailable", explanation: "The resume lists no projects (not scored as zero)." };
  } else if (items.length === 0) {
    projects = { key: "projects", label: CRITERION_LABEL.projects, score: PROJECT_VALUE.none, status: "assessed", explanation: "Projects are listed but none were found relevant to this job." };
  } else {
    const values = items.map((i) => PROJECT_VALUE[i.relevance]).sort((x, y) => y - x);
    const top3 = values.slice(0, 3);
    const value = 0.7 * values[0] + 0.3 * (top3.reduce((s, v) => s + v, 0) / top3.length);
    projects = {
      key: "projects",
      label: CRITERION_LABEL.projects,
      score: round1(value),
      status: "assessed",
      explanation: `Best project relevance ${items.find((i) => PROJECT_VALUE[i.relevance] === values[0])!.relevance}; 70% best project, 30% average of top three (high 100, medium 70, low 35, none 10).`,
    };
  }

  /* --- Weighted total over assessable criteria --- */
  const partial = { technical, experience, education, projects };
  const keys = Object.keys(partial) as CriterionKey[];
  // Not-applicable criteria are removed from the denominator; unavailable ones
  // are excluded too but reduce the reported evidence coverage.
  const applicable = keys.filter((k) => partial[k].status !== "not_applicable" && job.weights[k] > 0);
  const assessed = applicable.filter((k) => partial[k].status === "assessed");
  const applicableWeight = applicable.reduce((s, k) => s + job.weights[k], 0);
  const assessedWeight = assessed.reduce((s, k) => s + job.weights[k], 0);
  if (assessedWeight === 0) throw new InsufficientEvidenceError("There isn't enough information in the resume to assess any weighted criterion for this job.");

  const overall = round1(assessed.reduce((s, k) => s + partial[k].score! * job.weights[k], 0) / assessedWeight);
  const coverage = round1(applicableWeight ? (assessedWeight / applicableWeight) * 100 : 0);

  const criteria = Object.fromEntries(
    keys.map((k) => [
      k,
      {
        ...partial[k],
        weight: job.weights[k],
        contribution: assessed.includes(k) ? round1((partial[k].score! * job.weights[k]) / assessedWeight) : null,
      },
    ]),
  ) as Record<CriterionKey, CriterionResult>;

  const missingRequiredSkills = required.filter((s) => s.status === "absent");
  const matchingSkills = skills.filter((s) => s.status !== "absent");
  const { recommendation, reason } = recommend(overall, coverage, missingRequiredSkills);

  return {
    overall,
    coverage,
    criteria,
    skills,
    matchingSkills,
    missingRequiredSkills,
    recommendation,
    recommendationReason: reason,
    meetsPassThreshold: overall >= job.min_passing_score,
  };
}

export class InsufficientEvidenceError extends Error {}

export function recommend(overall: number, coverage: number, missing: SkillResult[]): { recommendation: Recommendation; reason: string } {
  const s = RULES.strong;
  const blockers: string[] = [];
  if (overall < s.minScore) blockers.push(`score ${overall} is below ${s.minScore}`);
  if (coverage < s.minCoverage) blockers.push(`only ${coverage}% of the weighted criteria could be assessed (needs ${s.minCoverage}%)`);
  if (missing.length > s.maxMissingRequired) blockers.push(`${missing.length} required skill${missing.length > 1 ? "s" : ""} not evidenced (${missing.map((m) => m.skill).join(", ")})`);

  if (blockers.length === 0) {
    return { recommendation: "strong_match", reason: `Score ${overall} ≥ ${s.minScore}, every required skill is evidenced, and ${coverage}% of criteria were assessable.` };
  }
  if (overall >= RULES.potential.minScore) {
    return { recommendation: "potential_match", reason: `Score ${overall} ≥ ${RULES.potential.minScore}, but not a strong match because ${blockers.join("; ")}.` };
  }
  return { recommendation: "low_match", reason: `Score ${overall} is below ${RULES.potential.minScore}${blockers.length > 1 ? `; also ${blockers.slice(1).join("; ")}` : ""}.` };
}
