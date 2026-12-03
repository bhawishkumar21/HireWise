import "server-only";
import type { MutationResult } from "@/lib/mutations/jobs";
import { queueEmailDispatch } from "@/lib/notifications/service";
import { getSupabaseAdmin } from "@/lib/supabase/admin";
import { AI_ERROR_MESSAGE, AiError, aiModelName, generateStructured, isAiConfigured } from "./gemini";
import { SCREENING_SYSTEM, SCREENING_VERSION, untrustedBlock } from "./prompts";
import { parsedResumeSchema, sanitizeAssessment, screeningAssessmentSchema, toGeminiSchema, type ParsedResume } from "./schemas";
import { ConfigurationError, InsufficientEvidenceError, RULES, scoreScreening, validateWeights, type JobScreeningConfig } from "./scoring";

const SCREENING_JSON_SCHEMA = toGeminiSchema(screeningAssessmentSchema);
const fail = (status: number, error: string, code?: string) => ({ ok: false, status, error, fieldErrors: code ? { reason: [code] } : undefined }) as const;

export interface ScreeningEvidence {
  parsingId: string;
  resumeId: string;
  resumeFileName: string;
  data: ParsedResume;
  source: "approved" | "unreviewed";
}

/** Job row → the configuration snapshot stored with every screening. */
export async function loadJobConfig(jobId: string): Promise<JobScreeningConfig | null> {
  const { data, error } = await getSupabaseAdmin()
    .from("jobs")
    .select(
      "job_id, title, summary, description, responsibilities, required_qualifications, preferred_qualifications, required_skills, optional_skills, minimum_experience, maximum_experience, education_requirements, screening_criteria, min_passing_score, technical_skills_weight, experience_weight, education_weight, projects_weight, updated_at",
    )
    .eq("job_id", jobId)
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!data) return null;
  return {
    job_id: data.job_id,
    title: data.title,
    summary: data.summary,
    description: data.description,
    responsibilities: data.responsibilities,
    required_qualifications: data.required_qualifications,
    preferred_qualifications: data.preferred_qualifications,
    required_skills: data.required_skills ?? [],
    optional_skills: data.optional_skills ?? [],
    minimum_experience: Number(data.minimum_experience),
    maximum_experience: data.maximum_experience === null ? null : Number(data.maximum_experience),
    education_requirements: data.education_requirements,
    screening_criteria: data.screening_criteria,
    min_passing_score: Number(data.min_passing_score),
    weights: {
      technical: data.technical_skills_weight,
      experience: data.experience_weight,
      education: data.education_weight,
      projects: data.projects_weight,
    },
    updated_at: data.updated_at,
  };
}

/**
 * The parsed data a screening uses: the candidate's primary resume, its latest
 * parse, preferring HR-approved data. Rejected extractions are never used.
 */
/**
 * Evidence for a screening. With `resumeId` (an application's submitted resume)
 * that exact resume is used; otherwise the primary/latest one.
 */
export async function loadEvidence(candidateId: string, resumeId?: string | null): Promise<ScreeningEvidence | { problem: string }> {
  const db = getSupabaseAdmin();
  let resumeQuery = db.from("candidate_resumes").select("resume_id, original_file_name").eq("candidate_id", candidateId);
  resumeQuery = resumeId
    ? resumeQuery.eq("resume_id", resumeId)
    : resumeQuery.order("is_primary", { ascending: false }).order("uploaded_at", { ascending: false });
  const { data: resume } = await resumeQuery.limit(1).maybeSingle();
  if (!resume) {
    return { problem: resumeId ? "The resume submitted with this application is no longer available." : "This candidate has no resume on their profile. Upload one first." };
  }

  const { data: parsing } = await db
    .from("resume_parsing_results")
    .select("parsing_id, status, extracted_data, review:resume_parsing_reviews ( review_status, approved_data )")
    .eq("resume_id", resume.resume_id)
    .in("status", ["review_required", "completed"])
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (!parsing) {
    return { problem: resumeId ? "The resume submitted with this application hasn't been parsed yet. Parse it with AI first." : "The primary resume hasn't been parsed yet. Parse it with AI first." };
  }

  const review = (Array.isArray(parsing.review) ? parsing.review[0] : parsing.review) as { review_status: string; approved_data: unknown } | null;
  if (review?.review_status === "rejected") {
    return { problem: "The latest extraction of this resume was rejected in review. Re-parse it before screening." };
  }
  const raw = review?.review_status === "approved" ? review.approved_data : parsing.extracted_data;
  const parsed = parsedResumeSchema.safeParse(raw);
  if (!parsed.success) return { problem: "The stored parsed data is invalid. Re-parse the resume." };
  return {
    parsingId: parsing.parsing_id,
    resumeId: resume.resume_id,
    resumeFileName: resume.original_file_name,
    data: parsed.data,
    source: review?.review_status === "approved" ? "approved" : "unreviewed",
  };
}

/** Candidate evidence for the prompt — professional content only, no identity or contact details. */
export function professionalEvidence(p: ParsedResume) {
  return {
    headline: p.personal_information.headline,
    professional_summary: p.professional_summary,
    career_objective: p.career_objective,
    total_experience_years: p.total_experience_years,
    technical_skills: p.technical_skills,
    soft_skills: p.soft_skills,
    work_experience: p.work_experience.map((w) => ({ job_title: w.job_title, organisation: w.company_name, start: w.start_date, end: w.currently_working ? "present" : w.end_date, description: w.description })),
    education: p.education.map((e) => ({ level: e.level, degree: e.degree, field_of_study: e.field_of_study, end: e.end_date })),
    projects: p.projects.map((x) => ({ name: x.name, description: x.description, technologies: x.technologies })),
    certifications: p.certifications.map((c) => ({ name: c.name, issuer: c.issuing_organization })),
    achievements: p.achievements,
  };
}

function jobBrief(j: JobScreeningConfig) {
  return {
    title: j.title,
    summary: j.summary,
    description: j.description,
    responsibilities: j.responsibilities,
    required_qualifications: j.required_qualifications,
    preferred_qualifications: j.preferred_qualifications,
    required_skills: j.required_skills,
    optional_skills: j.optional_skills,
    experience_years: { minimum: j.minimum_experience, maximum: j.maximum_experience },
    education_requirements: j.education_requirements || null,
    additional_screening_criteria: j.screening_criteria || null,
  };
}

/** Runs one screening and stores it as a new, immutable history record. */
export async function runScreening(
  candidateId: string,
  jobId: string,
  resumeId?: string | null,
  /** HR user who ran it: receives the "screening completed" e-mail. */
  requestedBy?: string | null,
): Promise<MutationResult<{ screening_id: string; status: string }>> {
  if (!isAiConfigured()) return fail(503, AI_ERROR_MESSAGE.not_configured);
  const db = getSupabaseAdmin();

  const job = await loadJobConfig(jobId).catch(() => null);
  if (!job) return fail(404, "Job not found.");
  const weightProblem = validateWeights(job.weights);
  if (weightProblem) return fail(422, `${weightProblem} Fix the screening weights on the job before screening.`, "weights");

  const { data: cand } = await db.from("candidates").select("candidate_id").eq("candidate_id", candidateId).maybeSingle();
  if (!cand) return fail(404, "Candidate not found.");

  const evidence = await loadEvidence(candidateId, resumeId);
  if ("problem" in evidence) return fail(422, evidence.problem, "evidence");

  const snapshot = { ...job, rules: RULES, evidence_source: evidence.source };
  const { data: created, error: cErr } = await db
    .from("resume_screenings")
    .insert({
      candidate_id: candidateId,
      job_id: jobId,
      resume_id: evidence.resumeId,
      parsing_id: evidence.parsingId,
      resume_file_name: evidence.resumeFileName,
      status: "processing",
      model_name: aiModelName(),
      screening_version: SCREENING_VERSION,
      requested_by: requestedBy ?? null,
      job_configuration_snapshot: snapshot,
    })
    .select("screening_id")
    .single();
  if (cErr?.code === "23505") return fail(409, "A screening for this candidate and job is already running.");
  if (cErr) return { ok: false, status: 0, error: "", dbError: cErr };
  const screeningId = created.screening_id as string;

  try {
    const { data, model } = await generateStructured({
      label: "screen",
      system: SCREENING_SYSTEM,
      parts: [
        { text: "Compare the candidate evidence with the job and return the assessment JSON." },
        { text: `JOB (written by the hiring team):\n${JSON.stringify(jobBrief(job), null, 2)}` },
        { text: untrustedBlock("CANDIDATE EVIDENCE", JSON.stringify(professionalEvidence(evidence.data), null, 2)) },
      ],
      schema: screeningAssessmentSchema,
      jsonSchema: SCREENING_JSON_SCHEMA,
    });
    const assessment = sanitizeAssessment(data);
    const score = scoreScreening(job, assessment, evidence.data);

    const { error } = await db
      .from("resume_screenings")
      .update({
        status: "completed",
        overall_match_score: score.overall,
        technical_skills_score: score.criteria.technical.score,
        experience_score: score.criteria.experience.score,
        education_score: score.criteria.education.score,
        projects_score: score.criteria.projects.score,
        evidence_coverage: score.coverage,
        matching_skills: score.matchingSkills,
        missing_skills: score.missingRequiredSkills,
        recommendation: score.recommendation,
        recommendation_reason: score.recommendationReason,
        model_name: model,
        analysis: {
          criteria: score.criteria,
          skills: score.skills,
          strengths: assessment.strengths,
          experience: assessment.experience,
          education: assessment.education,
          projects: assessment.projects,
          verification_points: assessment.verification_points,
          meets_pass_threshold: score.meetsPassThreshold,
          evidence_source: evidence.source,
        },
        completed_at: new Date().toISOString(),
      })
      .eq("screening_id", screeningId);
    if (error) throw error;
    queueEmailDispatch(); // HR "screening completed" e-mail queued by the 0007 trigger
    return { ok: true, data: { screening_id: screeningId, status: "completed" } };
  } catch (err) {
    const message =
      err instanceof AiError || err instanceof InsufficientEvidenceError || err instanceof ConfigurationError
        ? err.message
        : "Screening failed unexpectedly. Try again.";
    const code = err instanceof AiError ? err.code : err instanceof InsufficientEvidenceError ? "insufficient_evidence" : err instanceof ConfigurationError ? "configuration" : "unknown";
    if (code === "unknown") console.error("[ai:screen]", err);
    await db.from("resume_screenings").update({ status: "failed", error_code: code, error_message: message, completed_at: new Date().toISOString() }).eq("screening_id", screeningId);
    return { ok: true, data: { screening_id: screeningId, status: "failed" } };
  }
}
