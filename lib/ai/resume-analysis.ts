import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { CandidateSession } from "@/lib/auth";
import { getSupabaseAdmin } from "@/lib/supabase/admin";
import { AiError, aiModelName, generateStructured, isAiConfigured } from "./gemini";
import { jobsFingerprint, loadOpenJobs, matchJobs } from "./job-matching";
import { QUALITY_SYSTEM } from "./prompts";
import {
  ANALYSIS_VERSION,
  qualityAssessmentSchema,
  scoreQuality,
  type QualityAssessment,
  type QualityReport,
  type ResumeAnalysisRow,
} from "./resume-analysis-schemas";
import { ResumeFileError, resumeToParts } from "./resume-content";
import { parseResume } from "./resume-parser";
import { loadEvidence } from "./resume-screening";
import { cleanText, toGeminiSchema, uniqueStrings, type ParsedResume } from "./schemas";
import { RESUME_MIME_TYPES } from "@/lib/candidates/types";

/*
 * Candidate self-service resume analysis.
 *
 *  1. Ownership: the resume is looked up through the candidate's own RLS-bound
 *     client AND filtered by the session's candidate id.
 *  2. Reuse before spending: a finished analysis of the same resume version is
 *     returned as is (unless the candidate explicitly asks to reanalyse), and an
 *     existing parse of the resume is reused instead of reading it again.
 *  3. One run = (parse only if needed) + one quality call + one matching call.
 *     Job matching can fail on its own without losing the quality report.
 *  4. Every run is a new history row; nothing is overwritten.
 */

/** Analysis runs a candidate may start per 24 hours (each costs up to three AI calls). */
export const DAILY_ANALYSIS_LIMIT = 5;
/** A run still "processing" after this long is treated as abandoned (e.g. a server restart). */
const STALE_AFTER_MS = 10 * 60_000;
const QUALITY_JSON_SCHEMA = toGeminiSchema(qualityAssessmentSchema);

const COLUMNS =
  "analysis_id, resume_id, resume_file_name, status, overall_score, extracted, quality, match_status, matches, match_error, jobs_compared, jobs_available, jobs_fingerprint, matched_at, error_code, error_message, created_at, completed_at";

export type AnalysisResult = { ok: true; analysis_id: string; status: string; reused: boolean } | { ok: false; status: number; error: string };

/** Plain-language messages for candidates; technical detail stays in the server log. */
function candidateMessage(err: unknown): { code: string; message: string } {
  if (err instanceof ResumeFileError) return { code: "invalid_file", message: `${err.message} Make sure the file opens correctly and is a PDF or DOCX, then try again.` };
  if (err instanceof AiError) {
    const m: Partial<Record<AiError["code"], string>> = {
      not_configured: "AI resume analysis isn't available right now. Please try again later.",
      rate_limited: "The AI service is busy right now. Please wait a minute and try again.",
      timeout: "The analysis took too long. Please try again.",
      unavailable: "The AI service is temporarily unavailable. Please try again shortly.",
      blocked: "The AI service couldn't process this document. Try another version of your resume.",
      malformed_response: "The AI returned an incomplete answer. Please try again.",
      invalid_request: "The AI service couldn't read this file. Make sure it's a readable PDF or DOCX.",
    };
    return { code: err.code, message: m[err.code] ?? "The analysis failed unexpectedly. Please try again." };
  }
  return { code: "unknown", message: "The analysis failed unexpectedly. Please try again." };
}

/** Enough content to analyse? (A scanned image with no readable text yields almost nothing.) */
export function hasEnoughContent(p: ParsedResume): boolean {
  // Distinct sections with content; at least two are needed for a meaningful report.
  const sections = [
    Boolean(p.professional_summary || p.career_objective),
    p.technical_skills.length + p.tools.length + p.soft_skills.length > 0,
    p.work_experience.length > 0,
    p.education.length > 0,
    p.projects.length > 0,
  ];
  return sections.filter(Boolean).length >= 2;
}

function sanitizeQuality(a: QualityAssessment): QualityAssessment {
  const t = (v: string) => cleanText(v) ?? "";
  return {
    document_readability: a.document_readability,
    areas: a.areas.map((x) => ({ ...x, explanation: t(x.explanation) })),
    strengths: uniqueStrings(a.strengths, 8),
    weaknesses: uniqueStrings(a.weaknesses, 8),
    ats_indicators: a.ats_indicators.map((x) => ({ ...x, indicator: t(x.indicator), detail: t(x.detail) })).filter((x) => x.indicator),
    suggestions: a.suggestions
      .map((x) => ({ ...x, title: t(x.title), what: t(x.what), why: t(x.why), how: t(x.how), example: cleanText(x.example), original: cleanText(x.original) }))
      .filter((x) => x.title && x.how),
  };
}

async function assessQuality(storagePath: string, fileType: string): Promise<{ report: QualityReport; model: string }> {
  const parts = await resumeToParts(storagePath, fileType);
  const format = fileType === RESUME_MIME_TYPES.docx ? "docx" : "pdf";
  const { data, model } = await generateStructured({
    label: "quality",
    system: QUALITY_SYSTEM,
    parts: [{ text: `Review this resume (${format === "docx" ? "DOCX, given as extracted text" : "PDF document"}) and return the quality report JSON.` }, ...parts],
    schema: qualityAssessmentSchema,
    jsonSchema: QUALITY_JSON_SCHEMA,
  });
  try {
    return { report: scoreQuality(sanitizeQuality(data), format), model };
  } catch {
    throw new AiError("malformed_response", "The AI returned an incomplete answer.", false);
  }
}

/** Marks this candidate's abandoned runs as failed so they don't block a new one. */
async function expireStale(candidateId: string) {
  await getSupabaseAdmin()
    .from("resume_analyses")
    .update({ status: "failed", error_code: "stale", error_message: "The analysis was interrupted. Please run it again.", completed_at: new Date().toISOString() })
    .eq("candidate_id", candidateId)
    .eq("status", "processing")
    .lt("created_at", new Date(Date.now() - STALE_AFTER_MS).toISOString());
}

export async function analyzeResume(session: CandidateSession, resumeId: string, force: boolean): Promise<AnalysisResult> {
  const cid = session.candidateId;
  const { data: owned, error: oErr } = await session.client
    .from("candidate_resumes")
    .select("resume_id")
    .eq("resume_id", resumeId)
    .eq("candidate_id", cid)
    .maybeSingle();
  if (oErr) return { ok: false, status: 500, error: "Your resume could not be loaded." };
  if (!owned) return { ok: false, status: 404, error: "Resume not found." };
  if (!isAiConfigured()) return { ok: false, status: 503, error: "AI resume analysis isn't available right now. Please try again later." };

  const db = getSupabaseAdmin();
  const { data: resume } = await db
    .from("candidate_resumes")
    .select("resume_id, storage_path, file_type, original_file_name")
    .eq("resume_id", resumeId)
    .eq("candidate_id", cid)
    .single();
  if (!resume) return { ok: false, status: 404, error: "Resume not found." };

  await expireStale(cid);

  // Reuse: an up-to-date finished analysis of this exact resume version.
  if (!force) {
    const { data: done } = await db
      .from("resume_analyses")
      .select("analysis_id")
      .eq("candidate_id", cid)
      .eq("resume_id", resumeId)
      .eq("status", "completed")
      .eq("analysis_version", ANALYSIS_VERSION)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();
    if (done) return { ok: true, analysis_id: done.analysis_id as string, status: "completed", reused: true };
  }

  const since = new Date(Date.now() - 864e5).toISOString();
  const { count } = await db.from("resume_analyses").select("analysis_id", { count: "exact", head: true }).eq("candidate_id", cid).gte("created_at", since);
  if ((count ?? 0) >= DAILY_ANALYSIS_LIMIT) {
    return { ok: false, status: 429, error: `You've reached today's limit of ${DAILY_ANALYSIS_LIMIT} resume analyses. Your latest report is still available — please try again tomorrow.` };
  }

  const { data: created, error: cErr } = await db
    .from("resume_analyses")
    .insert({ candidate_id: cid, resume_id: resumeId, resume_file_name: resume.original_file_name, status: "processing", analysis_version: ANALYSIS_VERSION, model_name: aiModelName(), requested_by: session.user.id })
    .select("analysis_id")
    .single();
  if (cErr?.code === "23505") return { ok: false, status: 409, error: "An analysis is already running. Please wait for it to finish." };
  if (cErr || !created) {
    console.error("[analysis:create]", cErr?.code, cErr?.message);
    return { ok: false, status: 500, error: "The analysis could not be started. Please try again." };
  }
  const analysisId = created.analysis_id as string;
  const fail = async (code: string, message: string) => {
    await db.from("resume_analyses").update({ status: "failed", error_code: code, error_message: message, completed_at: new Date().toISOString() }).eq("analysis_id", analysisId);
    return { ok: true as const, analysis_id: analysisId, status: "failed", reused: false };
  };

  try {
    // 1. Structured details: reuse the latest usable parse of this resume, else read it now.
    let evidence = await loadEvidence(cid, resumeId);
    if ("problem" in evidence) {
      const parsed = await parseResume(resumeId, true);
      if (!parsed.ok) {
        return fail(
          parsed.status === 409 ? "busy" : parsed.status === 503 ? "not_configured" : "unreadable",
          parsed.status === 409
            ? "This resume is being read right now. Please try again in a moment."
            : parsed.status === 503
              ? "AI resume analysis isn't available right now. Please try again later."
              : "We couldn't read this resume. Make sure the file opens correctly and contains selectable text (not only a scanned image), then try again.",
        );
      }
      evidence = await loadEvidence(cid, resumeId);
      if ("problem" in evidence) return fail("unreadable", "We couldn't read this resume. Please try again.");
    }
    const parsed = evidence.data;
    if (!hasEnoughContent(parsed)) {
      return fail(
        "insufficient_content",
        "We could read very little from this resume — it may be a scanned image, or most sections may be empty. Upload a text-based PDF or DOCX with your skills, experience or education, then analyse again.",
      );
    }

    // 2. Quality report and job matching in parallel; matching may fail on its own.
    const jobs = await loadOpenJobs();
    const [quality, match] = await Promise.allSettled([assessQuality(resume.storage_path, resume.file_type), matchJobs(parsed, jobs)]);
    if (quality.status === "rejected") {
      const { code, message } = candidateMessage(quality.reason);
      if (code === "unknown") console.error("[analysis:quality]", quality.reason);
      return fail(code, message);
    }
    const now = new Date().toISOString();
    const matchCols =
      match.status === "fulfilled"
        ? {
            match_status: match.value.available === 0 ? "no_jobs" : "completed",
            matches: match.value.matches,
            match_error: null,
            jobs_compared: match.value.compared,
            jobs_available: match.value.available,
            jobs_fingerprint: match.value.fingerprint,
            matched_at: now,
          }
        : { match_status: "failed", matches: null, match_error: candidateMessage(match.reason).message, jobs_compared: 0, jobs_available: jobs.length, jobs_fingerprint: jobsFingerprint(jobs), matched_at: now };
    if (match.status === "rejected" && candidateMessage(match.reason).code === "unknown") console.error("[analysis:match]", match.reason);

    const { error: uErr } = await db
      .from("resume_analyses")
      .update({
        status: "completed",
        parsing_id: evidence.parsingId,
        overall_score: quality.value.report.overall,
        extracted: parsed,
        quality: quality.value.report,
        model_name: quality.value.model,
        completed_at: now,
        ...matchCols,
      })
      .eq("analysis_id", analysisId);
    if (uErr) throw uErr;
    return { ok: true, analysis_id: analysisId, status: "completed", reused: false };
  } catch (err) {
    const { code, message } = candidateMessage(err);
    if (code === "unknown") console.error("[analysis]", err);
    return fail(code, message);
  }
}

/**
 * Re-runs only the job matching of a finished analysis (one AI call), e.g. after
 * jobs were published or closed. Allowed when the open jobs changed, the last
 * matching failed, or it is more than an hour old — not on every click.
 */
export async function refreshMatches(session: CandidateSession, analysisId: string): Promise<AnalysisResult> {
  const db = getSupabaseAdmin();
  const { data: row } = await db
    .from("resume_analyses")
    .select("analysis_id, status, extracted, match_status, jobs_fingerprint, matched_at")
    .eq("analysis_id", analysisId)
    .eq("candidate_id", session.candidateId) // never reveal another candidate's analysis
    .maybeSingle();
  if (!row) return { ok: false, status: 404, error: "Analysis not found." };
  if (row.status !== "completed" || !row.extracted) return { ok: false, status: 409, error: "Only a finished analysis can be matched with jobs." };
  if (!isAiConfigured()) return { ok: false, status: 503, error: "AI job matching isn't available right now. Please try again later." };

  const jobs = await loadOpenJobs();
  const fresh = jobsFingerprint(jobs) !== row.jobs_fingerprint;
  const old = !row.matched_at || Date.now() - new Date(row.matched_at as string).getTime() > 3600_000;
  if (!fresh && !old && row.match_status !== "failed") {
    return { ok: true, analysis_id: analysisId, status: "completed", reused: true };
  }
  const now = new Date().toISOString();
  try {
    const m = await matchJobs(row.extracted as ParsedResume, jobs);
    await db
      .from("resume_analyses")
      .update({ match_status: m.available === 0 ? "no_jobs" : "completed", matches: m.matches, match_error: null, jobs_compared: m.compared, jobs_available: m.available, jobs_fingerprint: m.fingerprint, matched_at: now })
      .eq("analysis_id", analysisId);
    return { ok: true, analysis_id: analysisId, status: "completed", reused: false };
  } catch (err) {
    const { code, message } = candidateMessage(err);
    if (code === "unknown") console.error("[analysis:rematch]", err);
    await db.from("resume_analyses").update({ match_status: "failed", match_error: message, matched_at: now }).eq("analysis_id", analysisId);
    return { ok: false, status: 502, error: message };
  }
}

/* ---------- Reads (the candidate's own RLS-bound client) ---------- */

export type AnalysesRead = { ok: true; rows: ResumeAnalysisRow[] } | { ok: false; setupRequired: boolean; error: string };

export async function listMyAnalyses(client: SupabaseClient, candidateId: string): Promise<AnalysesRead> {
  const { data, error } = await client.from("resume_analyses").select(COLUMNS).eq("candidate_id", candidateId).order("created_at", { ascending: false }).limit(30);
  if (error) {
    // Table not created yet (migration 0012 not applied).
    const missing = error.code === "42P01" || error.code === "PGRST205" || /resume_analyses/.test(error.message ?? "");
    if (!missing) console.error("[analysis:list]", error.code, error.message);
    return { ok: false, setupRequired: missing, error: error.message };
  }
  const rows = (data ?? []).map((r) => ({ ...r, overall_score: r.overall_score === null ? null : Number(r.overall_score) })) as ResumeAnalysisRow[];
  return { ok: true, rows };
}

/** The current open-jobs fingerprint (to tell the candidate when matches are out of date). */
export async function currentJobsFingerprint(): Promise<string | null> {
  try {
    return jobsFingerprint(await loadOpenJobs());
  } catch {
    return null;
  }
}
