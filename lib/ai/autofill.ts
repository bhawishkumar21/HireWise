import "server-only";
import { z } from "zod";
import type { CandidateSession } from "@/lib/auth";
import { getSupabaseAdmin } from "@/lib/supabase/admin";
import { APPLY_SECTIONS, buildApplyRows, type SkippedItem } from "./apply-parsed";
import { sameEducation, sameExperience, sameName } from "./profile-match";
import { getParsingDetail } from "./queries";
import { parseResume } from "./resume-parser";
import { parsedResumeSchema, sanitizeParsedResume, type ParsedResume } from "./schemas";

/*
 * Candidate self-service "fill my profile from my resume". It reuses the HR
 * pipeline end to end: parseResume() (Gemini, untrusted-content prompt,
 * schema-validated + sanitised output) and apply_parsed_profile() (atomic,
 * duplicate-safe). The only differences: the candidate id always comes from
 * the session, and the candidate chooses field by field what to apply.
 */

/** AI runs a candidate may start per 24 hours (each costs a Gemini call). */
export const DAILY_PARSE_LIMIT = 6;

export type AutofillStart =
  | { ok: true; parsing_id: string; file_name: string; extracted: ParsedResume; reused: boolean }
  | { ok: false; status: number; error: string };

export async function startAutofill(session: CandidateSession, resumeId: string): Promise<AutofillStart> {
  // Ownership through the candidate's own RLS-bound client AND an explicit filter.
  const { data: resume, error } = await session.client
    .from("candidate_resumes")
    .select("resume_id, original_file_name")
    .eq("resume_id", resumeId)
    .eq("candidate_id", session.candidateId)
    .maybeSingle();
  if (error) return { ok: false, status: 500, error: "Your resume could not be loaded." };
  if (!resume) return { ok: false, status: 404, error: "Resume not found." };

  const db = getSupabaseAdmin();
  const { data: latest } = await db
    .from("resume_parsing_results")
    .select("parsing_id, status")
    .eq("resume_id", resumeId)
    .eq("candidate_id", session.candidateId)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  let parsingId: string;
  let reused = false;
  if (latest?.status === "review_required") {
    // Already read and not yet applied: reuse it (no second AI call).
    parsingId = latest.parsing_id as string;
    reused = true;
  } else if (latest && (latest.status === "pending" || latest.status === "processing")) {
    return { ok: false, status: 409, error: "We're still reading this resume. Please wait a moment and try again." };
  } else {
    const since = new Date(Date.now() - 864e5).toISOString();
    // Attempts, not rows: a failed parse is retried on the same row.
    const { data: recent } = await db
      .from("resume_parsing_results")
      .select("attempt_count")
      .eq("candidate_id", session.candidateId)
      .gte("last_attempt_at", since);
    const attempts = (recent ?? []).reduce((n, r) => n + Number(r.attempt_count ?? 1), 0);
    if (attempts >= DAILY_PARSE_LIMIT) {
      return { ok: false, status: 429, error: "You've reached today's limit for reading resumes with AI. Please try again tomorrow, or fill in your profile by hand." };
    }
    const r = await parseResume(resumeId, latest?.status === "completed");
    if (!r.ok) {
      // Technical AI errors stay in the server log; the candidate gets plain guidance.
      const msg =
        r.status === 503
          ? "Reading resumes with AI isn't available right now. You can still fill in your profile by hand."
          : r.status === 409
            ? r.error
            : "We couldn't read this file. Make sure it opens correctly and is a text-based PDF or DOCX (not a scanned image), then try again — or fill in your profile by hand.";
      return { ok: false, status: r.status || 502, error: msg };
    }
    parsingId = r.data.parsing_id;
  }

  const detail = await getParsingDetail(parsingId);
  if (!detail || detail.candidate_id !== session.candidateId || !detail.extracted_data) {
    return { ok: false, status: 502, error: "We couldn't read your resume. Please try again." };
  }
  return { ok: true, parsing_id: parsingId, file_name: resume.original_file_name as string, extracted: detail.extracted_data, reused };
}

/* ---------- Apply ---------- */

export const PERSONAL_FIELDS = ["full_name", "phone", "location", "professional_headline", "linkedin_url", "github_url", "portfolio_url"] as const;
export const SUMMARY_FIELDS = ["professional_summary", "career_objective"] as const;

export const applyBodySchema = z.object({
  data: parsedResumeSchema,
  /** Personal / summary fields the candidate chose to take from the resume. */
  personal_fields: z.array(z.enum(PERSONAL_FIELDS)).max(PERSONAL_FIELDS.length).default([]),
  summary_fields: z.array(z.enum(SUMMARY_FIELDS)).max(SUMMARY_FIELDS.length).default([]),
  sections: z.array(z.enum(APPLY_SECTIONS)).max(APPLY_SECTIONS.length),
});
export type ApplyBody = z.infer<typeof applyBodySchema>;

export type AutofillApply =
  | { ok: true; applied: Record<string, number>; skipped: SkippedItem[]; alreadyThere: number }
  | { ok: false; status: number; error: string };

export async function applyAutofill(session: CandidateSession, parsingId: string, body: ApplyBody): Promise<AutofillApply> {
  const detail = await getParsingDetail(parsingId);
  // Never reveal whether another candidate's parsing id exists.
  if (!detail || detail.candidate_id !== session.candidateId) return { ok: false, status: 404, error: "This resume reading was not found." };
  if (detail.status !== "review_required") return { ok: false, status: 409, error: "These details were already saved. Upload your resume again to read it once more." };

  const db = getSupabaseAdmin();
  const { data: cand } = await db.from("candidates").select("full_name").eq("candidate_id", session.candidateId).single();
  const data = sanitizeParsedResume(body.data);
  const { rows, skipped } = buildApplyRows(data, body.sections, cand?.full_name ?? "");

  // Only the fields the candidate ticked: nothing else is overwritten.
  const sections = new Set(body.sections);
  if (rows.personal) {
    const allowed = new Set<string>(body.personal_fields);
    rows.personal = Object.fromEntries(Object.entries(rows.personal).filter(([k]) => allowed.has(k)));
    if (!Object.keys(rows.personal).length) sections.delete("personal");
  }
  if (rows.summary) {
    const allowed = new Set<string>(body.summary_fields);
    rows.summary = Object.fromEntries(Object.entries(rows.summary).filter(([k]) => allowed.has(k)));
    if (!Object.keys(rows.summary).length) sections.delete("summary");
  }
  if (sections.size === 0) return { ok: false, status: 422, error: "Choose at least one detail to add to your profile." };

  // Skip entries the profile already has (looser than the database's exact check).
  const cid = session.candidateId;
  const [edu, exp, proj, cert] = await Promise.all([
    db.from("candidate_education").select("degree, institution, start_date, end_date").eq("candidate_id", cid),
    db.from("candidate_experience").select("company_name, job_title, start_date").eq("candidate_id", cid),
    db.from("candidate_projects").select("project_name").eq("candidate_id", cid),
    db.from("candidate_certifications").select("certification_name").eq("candidate_id", cid),
  ]);
  let alreadyThere = 0;
  const keep = <T,>(list: T[] | undefined, isDup: (x: T) => boolean) => {
    if (!list) return list;
    const out = list.filter((x) => !isDup(x));
    alreadyThere += list.length - out.length;
    return out;
  };
  type Row = Record<string, string | null>;
  rows.education = keep(rows.education as Row[] | undefined, (x) => (edu.data ?? []).some((e) => sameEducation(e as Row as never, x as never)));
  rows.experience = keep(rows.experience as Row[] | undefined, (x) => (exp.data ?? []).some((e) => sameExperience(e as never, x as never)));
  rows.projects = keep(rows.projects as Row[] | undefined, (x) => (proj.data ?? []).some((p) => sameName(p.project_name as string, x.project_name)));
  rows.certifications = keep(rows.certifications as Row[] | undefined, (x) => (cert.data ?? []).some((c) => sameName(c.certification_name as string, x.certification_name)));

  const { data: applied, error } = await db.rpc("apply_parsed_profile", {
    p_parsing_id: parsingId,
    p_approved_data: data,
    p_rows: rows,
    p_sections: [...sections],
  });
  if (error) {
    console.error("[autofill:apply]", error.code, error.message);
    return { ok: false, status: error.code === "HR409" ? 409 : 500, error: error.code === "HR409" ? "These details were already saved." : "Your profile could not be updated. Please try again." };
  }
  // Record that the candidate (not HR) reviewed and applied it.
  await db.from("resume_parsing_reviews").update({ reviewer_label: "candidate", reviewed_by: session.user.id }).eq("parsing_id", parsingId);
  return { ok: true, applied: (applied ?? {}) as Record<string, number>, skipped, alreadyThere };
}
