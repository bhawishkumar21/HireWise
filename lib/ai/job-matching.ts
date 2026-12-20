import "server-only";
import { createHash } from "node:crypto";
import { getAppSettings } from "@/lib/settings";
import { getSupabaseAdmin } from "@/lib/supabase/admin";
import { generateStructured } from "./gemini";
import { MATCHING_SYSTEM, untrustedBlock } from "./prompts";
import { matchBatchSchema, type JobMatch, type MatchBatch } from "./resume-analysis-schemas";
import { professionalEvidence } from "./resume-screening";
import { sanitizeAssessment, toGeminiSchema, uniqueStrings, type ParsedResume, type ScreeningAssessment } from "./schemas";
import { ConfigurationError, InsufficientEvidenceError, scoreScreening, type JobScreeningConfig } from "./scoring";

/*
 * Candidate job matching against the REAL published jobs.
 *
 * Gemini only supplies evidence (skill present/related/absent, experience and
 * education comparison). The percentage comes from scoreScreening() — the same
 * deterministic, documented rules HR screening uses, with each job's own
 * weights — so the number is reproducible and explainable.
 */

/** Jobs compared per run (one AI call). More open jobs are pre-ranked by skill overlap. */
export const MAX_JOBS_PER_RUN = 12;
const MATCH_JSON_SCHEMA = toGeminiSchema(matchBatchSchema);

export interface OpenJob extends JobScreeningConfig {
  department: string | null;
  location: string;
  employment_type: string;
  workplace_type: string;
}

const today = () => new Date().toISOString().slice(0, 10);

/** Published, public, still-open jobs — exactly what candidates can apply for. */
export async function loadOpenJobs(): Promise<OpenJob[]> {
  const { data, error } = await getSupabaseAdmin()
    .from("jobs")
    .select(
      "job_id, title, summary, description, responsibilities, required_qualifications, preferred_qualifications, required_skills, optional_skills, minimum_experience, maximum_experience, education_requirements, technical_skills_weight, experience_weight, education_weight, projects_weight, updated_at, location, employment_type, workplace_type, department:departments ( name )",
    )
    .eq("status", "published")
    .eq("visibility", "public")
    .or(`application_deadline.is.null,application_deadline.gte.${today()}`)
    .order("published_at", { ascending: false, nullsFirst: false })
    .limit(200);
  if (error) throw new Error(`Failed to load jobs: ${error.message}`);
  return (data ?? []).map((j) => {
    const d = j.department as { name: string } | { name: string }[] | null;
    return {
      job_id: j.job_id,
      title: j.title,
      summary: j.summary ?? "",
      description: j.description ?? "",
      responsibilities: j.responsibilities ?? "",
      required_qualifications: j.required_qualifications ?? "",
      preferred_qualifications: j.preferred_qualifications ?? "",
      required_skills: j.required_skills ?? [],
      optional_skills: j.optional_skills ?? [],
      minimum_experience: Number(j.minimum_experience ?? 0),
      maximum_experience: j.maximum_experience === null ? null : Number(j.maximum_experience),
      education_requirements: j.education_requirements ?? "",
      // HR-internal screening notes and pass marks are never used on the candidate side.
      screening_criteria: "",
      min_passing_score: 0,
      weights: { technical: j.technical_skills_weight, experience: j.experience_weight, education: j.education_weight, projects: j.projects_weight },
      updated_at: j.updated_at,
      department: Array.isArray(d) ? (d[0]?.name ?? null) : (d?.name ?? null),
      location: j.location ?? "",
      employment_type: j.employment_type,
      workplace_type: j.workplace_type,
    };
  });
}

/** Changes whenever a job opens, closes or is edited — used to offer a refresh. */
export function jobsFingerprint(jobs: Pick<OpenJob, "job_id" | "updated_at">[]): string {
  const key = jobs.map((j) => `${j.job_id}:${j.updated_at}`).sort().join("|");
  return createHash("sha256").update(key).digest("hex").slice(0, 32);
}

const tokens = (s: string) => s.toLowerCase().split(/[^\p{L}\p{N}+#.]+/u).filter((t) => t.length > 1);

/** Cheap, transparent pre-ranking used only when there are more jobs than one run compares. */
function preRank(jobs: OpenJob[], p: ParsedResume): OpenJob[] {
  if (jobs.length <= MAX_JOBS_PER_RUN) return jobs;
  const mine = new Set([...p.technical_skills, ...p.tools, ...p.projects.flatMap((x) => x.technologies)].map((x) => x.toLowerCase()));
  const words = new Set(tokens([p.personal_information.headline, ...p.work_experience.map((w) => w.job_title)].filter(Boolean).join(" ")));
  const score = (j: OpenJob) =>
    [...j.required_skills, ...j.optional_skills].filter((x) => mine.has(x.toLowerCase())).length * 2 + tokens(j.title).filter((t) => words.has(t)).length;
  return [...jobs].sort((a, b) => score(b) - score(a)).slice(0, MAX_JOBS_PER_RUN);
}

function jobBrief(ref: string, j: OpenJob) {
  return {
    job_ref: ref,
    title: j.title,
    summary: j.summary,
    description: j.description.slice(0, 2500),
    responsibilities: j.responsibilities.slice(0, 1500),
    required_qualifications: j.required_qualifications.slice(0, 1200),
    preferred_qualifications: j.preferred_qualifications.slice(0, 800),
    required_skills: j.required_skills,
    optional_skills: j.optional_skills,
    experience_years: { minimum: j.minimum_experience, maximum: j.maximum_experience },
    education_requirements: j.education_requirements || null,
  };
}

/** Batch evidence item → the assessment shape scoreScreening() expects. */
function toAssessment(x: MatchBatch["jobs"][number]): ScreeningAssessment {
  return sanitizeAssessment({
    required_skills: x.required_skills,
    optional_skills: x.optional_skills,
    experience: { relevant_years: x.experience.relevant_years, relevance: x.experience.relevance, relevant_roles: [], summary: x.experience.summary },
    education: { requirement_met: x.education.requirement_met, candidate_education: null, summary: x.education.summary },
    projects: { items: x.projects.items.map((i) => ({ ...i, technologies: [] })), summary: x.projects.summary },
    strengths: [],
    verification_points: [],
  });
}

export interface MatchRun {
  matches: JobMatch[];
  compared: number;
  available: number;
  fingerprint: string;
  model: string | null;
}

/** Compares the candidate's resume evidence with the open jobs (one AI call, or none when no jobs are open). */
export async function matchJobs(parsed: ParsedResume, jobs?: OpenJob[]): Promise<MatchRun> {
  const open = jobs ?? (await loadOpenJobs());
  const fingerprint = jobsFingerprint(open);
  if (open.length === 0) return { matches: [], compared: 0, available: 0, fingerprint, model: null };

  const selected = preRank(open, parsed);
  const refs = new Map(selected.map((j, i) => [`J${i + 1}`, j]));
  const { data, model } = await generateStructured({
    label: "match",
    system: MATCHING_SYSTEM,
    parts: [
      { text: `Compare the candidate evidence with each of the ${selected.length} jobs and return the JSON.` },
      { text: `JOBS (written by the hiring team):\n${JSON.stringify([...refs].map(([ref, j]) => jobBrief(ref, j)), null, 2)}` },
      // Professional content only: no name, contact details or links leave the server.
      { text: untrustedBlock("CANDIDATE EVIDENCE", JSON.stringify(professionalEvidence(parsed), null, 2)) },
    ],
    schema: matchBatchSchema,
    jsonSchema: MATCH_JSON_SCHEMA,
  });

  const company = (await getAppSettings()).organization_name;
  const matches: JobMatch[] = [];
  for (const item of data.jobs) {
    const job = refs.get(item.job_ref.trim());
    if (!job) continue; // unknown or duplicated reference: ignored, never guessed
    refs.delete(item.job_ref.trim());
    try {
      const score = scoreScreening(job, toAssessment(item), parsed);
      matches.push({
        job_id: job.job_id,
        title: job.title,
        company,
        department: job.department,
        location: job.location,
        employment_type: job.employment_type,
        workplace_type: job.workplace_type,
        summary: job.summary,
        required_skills: job.required_skills,
        optional_skills: job.optional_skills,
        minimum_experience: job.minimum_experience,
        education_requirements: job.education_requirements,
        overall: score.overall,
        coverage: score.coverage,
        recommendation: score.recommendation,
        recommendation_reason: score.recommendationReason,
        criteria: score.criteria,
        skills: score.skills,
        experience_summary: item.experience.summary,
        education_summary: item.education.summary,
        education_requirement_met: item.education.requirement_met,
        fit_summary: uniqueStrings([item.fit_summary], 1)[0] ?? "",
      });
    } catch (err) {
      // A job with broken screening weights, or nothing assessable, is left out rather than given an arbitrary score.
      if (!(err instanceof ConfigurationError) && !(err instanceof InsufficientEvidenceError)) throw err;
    }
  }
  matches.sort((a, b) => b.overall - a.overall || a.title.localeCompare(b.title));
  return { matches, compared: selected.length, available: open.length, fingerprint, model };
}
