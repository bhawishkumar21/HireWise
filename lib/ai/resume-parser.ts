import "server-only";
import type { MutationResult } from "@/lib/mutations/jobs";
import { queueEmailDispatch } from "@/lib/notifications/service";
import { getSupabaseAdmin } from "@/lib/supabase/admin";
import { AI_ERROR_MESSAGE, AiError, aiModelName, generateStructured, isAiConfigured } from "./gemini";
import { PARSING_PROMPT_VERSION, PARSING_SYSTEM } from "./prompts";
import { ResumeFileError, resumeToParts } from "./resume-content";
import { parsedResumeSchema, sanitizeParsedResume, toGeminiSchema } from "./schemas";

const PARSE_JSON_SCHEMA = toGeminiSchema(parsedResumeSchema);
const fail = (status: number, error: string) => ({ ok: false, status, error }) as const;

interface ResumeRow {
  resume_id: string;
  candidate_id: string;
  storage_path: string;
  file_type: string;
  original_file_name: string;
}

/**
 * Parses one resume version.
 * - A failed attempt is retried on the SAME row (attempt_count increments).
 * - An in-flight parse blocks a second one (unique partial index).
 * - A finished parse is only repeated when `force` (explicit "Re-parse").
 */
export async function parseResume(resumeId: string, force = false): Promise<MutationResult<{ parsing_id: string; status: string }>> {
  if (!isAiConfigured()) return fail(503, AI_ERROR_MESSAGE.not_configured);
  const db = getSupabaseAdmin();

  const { data: resume, error: rErr } = await db
    .from("candidate_resumes")
    .select("resume_id, candidate_id, storage_path, file_type, original_file_name")
    .eq("resume_id", resumeId)
    .maybeSingle();
  if (rErr) return { ok: false, status: 0, error: "", dbError: rErr };
  if (!resume) return fail(404, "Resume not found.");
  const r = resume as ResumeRow;

  const { data: latest, error: lErr } = await db
    .from("resume_parsing_results")
    .select("parsing_id, status")
    .eq("resume_id", resumeId)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (lErr) return { ok: false, status: 0, error: "", dbError: lErr };

  if (latest && (latest.status === "pending" || latest.status === "processing")) {
    return fail(409, "This resume is already being parsed. Wait for it to finish.");
  }
  if (latest && latest.status !== "failed" && !force) {
    return fail(409, "This resume has already been parsed. Use “Re-parse” to run it again.");
  }

  // Claim the attempt in the database before calling the AI.
  const now = new Date().toISOString();
  let parsingId: string;
  if (latest?.status === "failed") {
    const { data: row } = await db.from("resume_parsing_results").select("attempt_count").eq("parsing_id", latest.parsing_id).single();
    const { data: claimed, error } = await db
      .from("resume_parsing_results")
      .update({ status: "processing", started_at: now, last_attempt_at: now, error_code: null, error_message: null, attempt_count: (row?.attempt_count ?? 0) + 1 })
      .eq("parsing_id", latest.parsing_id)
      .eq("status", "failed") // lost-update guard: only one retry wins
      .select("parsing_id");
    if (error?.code === "23505" || (!error && !claimed?.length)) return fail(409, "This resume is already being parsed.");
    if (error) return { ok: false, status: 0, error: "", dbError: error };
    parsingId = latest.parsing_id;
  } else {
    const { data: created, error } = await db
      .from("resume_parsing_results")
      .insert({
        candidate_id: r.candidate_id,
        resume_id: r.resume_id,
        resume_file_name: r.original_file_name,
        status: "processing",
        attempt_count: 1,
        started_at: now,
        last_attempt_at: now,
        model_name: aiModelName(),
        prompt_version: PARSING_PROMPT_VERSION,
      })
      .select("parsing_id")
      .single();
    if (error?.code === "23505") return fail(409, "This resume is already being parsed.");
    if (error) return { ok: false, status: 0, error: "", dbError: error };
    parsingId = created.parsing_id as string;
  }

  try {
    const parts = await resumeToParts(r.storage_path, r.file_type);
    const { data, model } = await generateStructured({
      label: "parse",
      system: PARSING_SYSTEM,
      parts: [{ text: "Extract the resume into the JSON schema." }, ...parts],
      schema: parsedResumeSchema,
      jsonSchema: PARSE_JSON_SCHEMA,
    });
    const extracted = sanitizeParsedResume(data);
    const { error } = await db
      .from("resume_parsing_results")
      .update({ status: "review_required", extracted_data: extracted, model_name: model, prompt_version: PARSING_PROMPT_VERSION, completed_at: new Date().toISOString() })
      .eq("parsing_id", parsingId);
    if (error) throw error;
    queueEmailDispatch(); // resume-processed e-mail queued by the 0007 trigger
    return { ok: true, data: { parsing_id: parsingId, status: "review_required" } };
  } catch (err) {
    const { code, message } =
      err instanceof AiError
        ? { code: err.code, message: err.message }
        : err instanceof ResumeFileError
          ? { code: "invalid_file", message: err.message }
          : { code: "unknown", message: "Parsing failed unexpectedly. Try again." };
    if (!(err instanceof AiError) && !(err instanceof ResumeFileError)) console.error("[ai:parse]", err);
    await db
      .from("resume_parsing_results")
      .update({ status: "failed", error_code: code, error_message: message, completed_at: new Date().toISOString() })
      .eq("parsing_id", parsingId);
    if (code === "invalid_file") queueEmailDispatch();
    return fail(code === "not_configured" ? 503 : code === "invalid_file" ? 422 : 502, message);
  }
}
