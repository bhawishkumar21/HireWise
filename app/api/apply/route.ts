import { randomUUID } from "node:crypto";
import { jsonError, postgresErrorResponse } from "@/lib/api";
import { triggerN8nWebhook } from "@/lib/n8n";
import { getSupabaseAdmin, RESUME_BUCKET } from "@/lib/supabase/admin";
import type { ApplyResponse } from "@/lib/types";
import { applicationSchema, fieldErrorsOf, todayUTC, validateResumeFile } from "@/lib/validation";

/** Signed link handed to n8n so it can download the PDF from the private bucket. */
const N8N_RESUME_LINK_TTL_SECONDS = 60 * 60 * 24 * 7;

/**
 * POST /api/apply  (multipart/form-data)
 * Fields: job_id, full_name, email, phone, resume (PDF)
 *
 * 1. Validate input + PDF   2. Reject duplicates (email × job)
 * 3. Find-or-create candidate   4. Upload resume to Storage
 * 5. Insert application (trigger logs history)   6. Notify n8n
 */
export async function POST(request: Request) {
  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return jsonError(400, "Expected multipart/form-data.");
  }

  const text = (key: string) => {
    const value = form.get(key);
    return typeof value === "string" ? value : "";
  };
  const parsed = applicationSchema.safeParse({
    job_id: text("job_id"),
    full_name: text("full_name"),
    email: text("email"),
    phone: text("phone"),
  });
  const resume = form.get("resume");
  const file = resume instanceof File ? resume : null;
  const fileError = validateResumeFile(file);

  if (!parsed.success || fileError || !file) {
    const fieldErrors = parsed.success ? {} : fieldErrorsOf(parsed.error);
    if (fileError) fieldErrors.resume = [fileError];
    return jsonError(422, "Please fix the highlighted fields.", fieldErrors);
  }
  const input = parsed.data;

  // Verify real PDF content, not just the extension / declared MIME type.
  const bytes = new Uint8Array(await file.arrayBuffer());
  if (new TextDecoder().decode(bytes.subarray(0, 5)) !== "%PDF-") {
    return jsonError(422, "Please fix the highlighted fields.", {
      resume: ["The file does not appear to be a valid PDF"],
    });
  }

  const supabase = getSupabaseAdmin();

  // Job must be published, public and before its deadline (the DB trigger
  // enforces published + deadline too).
  const { data: job, error: jobError } = await supabase
    .from("jobs")
    .select("job_id, status, visibility, application_deadline")
    .eq("job_id", input.job_id)
    .maybeSingle();
  if (jobError) return postgresErrorResponse(jobError, "apply:job");
  const deadlinePassed = Boolean(job?.application_deadline && job.application_deadline < todayUTC());
  if (!job || job.status !== "published" || job.visibility !== "public" || deadlinePassed) {
    return jsonError(422, "This position is no longer accepting applications.", {
      job_id: ["Position is closed"],
    });
  }

  // Find-or-create the candidate by e-mail.
  const candidate = await findOrCreateCandidate(input);
  if ("response" in candidate) return candidate.response;
  const candidateId = candidate.id;

  // Server-side duplicate guard (unique constraint is the final backstop).
  const { data: existing, error: dupError } = await supabase
    .from("applications")
    .select("application_id")
    .eq("candidate_id", candidateId)
    .eq("job_id", input.job_id)
    .maybeSingle();
  if (dupError) return postgresErrorResponse(dupError, "apply:duplicate");
  if (existing) return duplicateResponse();

  // Upload the resume under a pre-generated application id.
  const applicationId = randomUUID();
  const resumePath = `${input.job_id}/${applicationId}.pdf`;
  const { error: uploadError } = await supabase.storage
    .from(RESUME_BUCKET)
    .upload(resumePath, bytes, { contentType: "application/pdf", upsert: false });
  if (uploadError) {
    console.error("[apply] upload failed", uploadError);
    return jsonError(502, "Could not upload your resume. Please try again.");
  }

  const { error: insertError } = await supabase.from("applications").insert({
    application_id: applicationId,
    candidate_id: candidateId,
    job_id: input.job_id,
    resume_path: resumePath,
  });
  if (insertError) {
    // Don't leave an orphaned file behind.
    await supabase.storage.from(RESUME_BUCKET).remove([resumePath]);
    if (insertError.code === "23505") return duplicateResponse();
    return postgresErrorResponse(insertError, "apply:insert");
  }

  const { data: signed } = await supabase.storage
    .from(RESUME_BUCKET)
    .createSignedUrl(resumePath, N8N_RESUME_LINK_TTL_SECONDS);

  const notification = await triggerN8nWebhook("parse_resume", {
    application_id: applicationId,
    candidate_id: candidateId,
    job_id: input.job_id,
    resume_url: signed?.signedUrl ?? null,
    resume_path: resumePath,
    submitted_at: new Date().toISOString(),
  });

  const body: ApplyResponse = { application_id: applicationId, notification };
  return Response.json(body, { status: 201 });
}

function duplicateResponse() {
  return jsonError(409, "You have already applied for this position with this email.", {
    email: ["Already applied for this position"],
  });
}

async function findOrCreateCandidate(input: {
  full_name: string;
  email: string;
  phone: string;
}): Promise<{ id: string } | { response: Response }> {
  const supabase = getSupabaseAdmin();

  const { data: found, error } = await supabase
    .from("candidates")
    .select("candidate_id")
    .eq("email", input.email)
    .maybeSingle();
  if (error) return { response: postgresErrorResponse(error, "apply:candidate") };
  if (found) return { id: found.candidate_id as string };

  const { data: created, error: createError } = await supabase
    .from("candidates")
    .insert({ full_name: input.full_name, email: input.email, phone: input.phone })
    .select("candidate_id")
    .single();

  if (createError?.code === "23505") {
    // Lost a race with a concurrent submission — reuse that row.
    const { data: raced } = await supabase
      .from("candidates")
      .select("candidate_id")
      .eq("email", input.email)
      .single();
    if (raced) return { id: raced.candidate_id as string };
  }
  if (createError || !created) {
    return { response: postgresErrorResponse(createError!, "apply:create-candidate") };
  }
  return { id: created.candidate_id as string };
}
