import "server-only";
import { randomUUID } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { MutationResult } from "@/lib/mutations/jobs";
import { getSupabaseAdmin } from "@/lib/supabase/admin";
import { AVATAR_BUCKET, checkAvatarFile, checkResumeFile, RESUME_BUCKET, sniffImage, sniffResume } from "./storage";
import type { ListSection } from "./types";
import type { z } from "zod";
import type { createCandidateSchema, hrPersonalInfoSchema, personalInfoSchema, summarySchema } from "./validation";

/**
 * Candidate write operations. Every call receives the Supabase client to act
 * with: the service client for HR, or the signed-in user's RLS-bound client for
 * the portal. Every statement is also filtered by candidate_id, so a client
 * can never touch another candidate's rows even if an id is guessed.
 */

type Result<T> = MutationResult<T>;
const ok = <T>(data: T): Result<T> => ({ ok: true, data });
const fail = (status: number, error: string, fieldErrors?: Record<string, string[]>) =>
  ({ ok: false, status, error, fieldErrors }) as const;
const dbFail = (dbError: import("@supabase/supabase-js").PostgrestError) => ({ ok: false, status: 0, error: "", dbError }) as const;

const SECTION_TABLES: Record<ListSection, { table: string; id: string }> = {
  education: { table: "candidate_education", id: "education_id" },
  experience: { table: "candidate_experience", id: "experience_id" },
  projects: { table: "candidate_projects", id: "project_id" },
  certifications: { table: "candidate_certifications", id: "certification_id" },
  skills: { table: "candidate_skills", id: "skill_id" },
};

/* ---------- Candidate record ---------- */

export async function createCandidate(input: z.output<typeof createCandidateSchema>): Promise<Result<{ candidate_id: string }>> {
  const { data, error } = await getSupabaseAdmin().from("candidates").insert(input).select("candidate_id").single();
  if (error?.code === "23505") {
    return fail(409, "A candidate with this email already exists.", { email: ["A candidate with this email already exists"] });
  }
  if (error) return dbFail(error);
  return ok({ candidate_id: data.candidate_id as string });
}

export async function updatePersonalInfo(
  client: SupabaseClient,
  candidateId: string,
  input: z.output<typeof personalInfoSchema> | z.output<typeof hrPersonalInfoSchema>,
): Promise<Result<{ candidate_id: string }>> {
  if ("email" in input) {
    // HR edit: a linked account owns its email address.
    const { data: current, error } = await client.from("candidates").select("email, user_id").eq("candidate_id", candidateId).maybeSingle();
    if (error) return dbFail(error);
    if (!current) return fail(404, "Candidate not found.");
    if (current.user_id && current.email !== input.email) {
      return fail(409, "This candidate signs in with their email, so it can't be changed here.", {
        email: ["Linked to the candidate's account — they must change it themselves"],
      });
    }
  }
  const { data, error } = await client.from("candidates").update(input).eq("candidate_id", candidateId).select("candidate_id");
  if (error?.code === "23505") return fail(409, "Another candidate already uses this email.", { email: ["Another candidate already uses this email"] });
  if (error) return dbFail(error);
  if (!data?.length) return fail(404, "Candidate not found.");
  return ok({ candidate_id: candidateId });
}

export async function updateSummary(
  client: SupabaseClient,
  candidateId: string,
  input: z.output<typeof summarySchema>,
): Promise<Result<{ candidate_id: string }>> {
  const { data, error } = await client.from("candidates").update(input).eq("candidate_id", candidateId).select("candidate_id");
  if (error) return dbFail(error);
  if (!data?.length) return fail(404, "Candidate not found.");
  return ok({ candidate_id: candidateId });
}

/** HR only. Removes the row (sections cascade) and then the stored files. */
export async function deleteCandidate(candidateId: string): Promise<Result<{ candidate_id: string }>> {
  const admin = getSupabaseAdmin();
  const [cand, resumes] = await Promise.all([
    admin.from("candidates").select("profile_picture_path").eq("candidate_id", candidateId).maybeSingle(),
    admin.from("candidate_resumes").select("storage_path").eq("candidate_id", candidateId),
  ]);
  if (cand.error) return dbFail(cand.error);
  if (resumes.error) return dbFail(resumes.error);
  if (!cand.data) return fail(404, "Candidate not found.");

  const { error } = await admin.from("candidates").delete().eq("candidate_id", candidateId);
  if (error) return dbFail(error); // HR409 when the candidate has applications

  const resumePaths = (resumes.data ?? []).map((r) => r.storage_path as string);
  if (resumePaths.length) await admin.storage.from(RESUME_BUCKET).remove(resumePaths);
  if (cand.data.profile_picture_path) await admin.storage.from(AVATAR_BUCKET).remove([cand.data.profile_picture_path]);
  return ok({ candidate_id: candidateId });
}

/* ---------- List sections (education, experience, projects, certifications, skills) ---------- */

export async function createSectionItem(
  client: SupabaseClient,
  candidateId: string,
  section: ListSection,
  input: Record<string, unknown>,
): Promise<Result<{ id: string }>> {
  const { table, id } = SECTION_TABLES[section];
  const { data, error } = await client.from(table).insert({ ...input, candidate_id: candidateId }).select(id).single();
  if (error?.code === "23505" && section === "skills") {
    return fail(409, "This skill is already on the profile.", { skill_name: ["Already added"] });
  }
  if (error) return dbFail(error);
  return ok({ id: (data as unknown as Record<string, string>)[id] });
}

export async function updateSectionItem(
  client: SupabaseClient,
  candidateId: string,
  section: ListSection,
  itemId: string,
  input: Record<string, unknown>,
): Promise<Result<{ id: string }>> {
  if (section === "skills") return fail(405, "Skills can be added or removed, not edited.");
  const { table, id } = SECTION_TABLES[section];
  const { data, error } = await client.from(table).update(input).eq(id, itemId).eq("candidate_id", candidateId).select(id);
  if (error) return dbFail(error);
  if (!data?.length) return fail(404, "Record not found.");
  return ok({ id: itemId });
}

export async function deleteSectionItem(
  client: SupabaseClient,
  candidateId: string,
  section: ListSection,
  itemId: string,
): Promise<Result<{ id: string }>> {
  const { table, id } = SECTION_TABLES[section];
  const { data, error } = await client.from(table).delete().eq(id, itemId).eq("candidate_id", candidateId).select(id);
  if (error) return dbFail(error);
  if (!data?.length) return fail(404, "Record not found.");
  return ok({ id: itemId });
}

/* ---------- Resumes ---------- */

interface ResumeRow {
  resume_id: string;
  storage_path: string;
  original_file_name: string;
  is_primary: boolean;
}

async function storeResumeFile(client: SupabaseClient, candidateId: string, file: File) {
  const check = checkResumeFile(file);
  if ("error" in check) return { stored: false, result: fail(422, check.error, { file: [check.error] }) } as const;
  const bytes = new Uint8Array(await file.arrayBuffer());
  if (!sniffResume(bytes, check.ext)) {
    const msg = `This doesn't look like a valid ${check.ext.toUpperCase()} file`;
    return { stored: false, result: fail(422, msg, { file: [msg] }) } as const;
  }
  const resumeId = randomUUID();
  const path = `${candidateId}/resume-${resumeId}.${check.ext}`;
  const { error } = await client.storage.from(RESUME_BUCKET).upload(path, bytes, { contentType: check.type, upsert: false });
  if (error) {
    console.error("[resume:upload]", error);
    return { stored: false, result: fail(502, "The file could not be stored. Please try again.") } as const;
  }
  return { stored: true, resumeId, path, type: check.type, name: file.name.slice(0, 255), size: file.size } as const;
}

export async function uploadResume(client: SupabaseClient, candidateId: string, file: File, makePrimary: boolean): Promise<Result<{ resume_id: string }>> {
  const stored = await storeResumeFile(client, candidateId, file);
  if (!stored.stored) return stored.result;

  const { error } = await client.from("candidate_resumes").insert({
    resume_id: stored.resumeId,
    candidate_id: candidateId,
    original_file_name: stored.name,
    storage_path: stored.path,
    file_type: stored.type,
    file_size: stored.size,
    is_primary: makePrimary,
  });
  if (error) {
    await client.storage.from(RESUME_BUCKET).remove([stored.path]); // no orphaned file
    return dbFail(error);
  }
  return ok({ resume_id: stored.resumeId });
}

async function loadResume(client: SupabaseClient, candidateId: string, resumeId: string): Promise<Result<ResumeRow>> {
  const { data, error } = await client
    .from("candidate_resumes")
    .select("resume_id, storage_path, original_file_name, is_primary")
    .eq("resume_id", resumeId)
    .eq("candidate_id", candidateId)
    .maybeSingle();
  if (error) return dbFail(error);
  if (!data) return fail(404, "Resume not found.");
  return ok(data as ResumeRow);
}

/** New file takes the old version's place (and its primary flag). */
export async function replaceResume(client: SupabaseClient, candidateId: string, resumeId: string, file: File): Promise<Result<{ resume_id: string }>> {
  const old = await loadResume(client, candidateId, resumeId);
  if (!old.ok) return old;

  const created = await uploadResume(client, candidateId, file, old.data.is_primary);
  if (!created.ok) return created;

  // A version submitted with an application is kept (the FK is RESTRICT) so
  // HR always sees what was sent; the new upload simply becomes the current one.
  if (await isAttachedToApplication(candidateId, resumeId)) return created;

  const { error } = await client.from("candidate_resumes").delete().eq("resume_id", resumeId).eq("candidate_id", candidateId);
  if (error) return dbFail(error);
  await client.storage.from(RESUME_BUCKET).remove([old.data.storage_path]);
  return created;
}

async function isAttachedToApplication(candidateId: string, resumeId: string) {
  const { count } = await getSupabaseAdmin()
    .from("applications")
    .select("application_id", { count: "exact", head: true })
    .eq("candidate_id", candidateId)
    .eq("resume_id", resumeId);
  return (count ?? 0) > 0;
}

export async function deleteResume(client: SupabaseClient, candidateId: string, resumeId: string): Promise<Result<{ resume_id: string }>> {
  const old = await loadResume(client, candidateId, resumeId);
  if (!old.ok) return old;
  if (await isAttachedToApplication(candidateId, resumeId))
    return fail(409, "This resume was submitted with an application, so it is kept as part of that record. Upload a new resume instead.");
  // Row first (the trigger promotes the next primary), then the file.
  const { error } = await client.from("candidate_resumes").delete().eq("resume_id", resumeId).eq("candidate_id", candidateId);
  if (error) return dbFail(error);
  const removed = await client.storage.from(RESUME_BUCKET).remove([old.data.storage_path]);
  if (removed.error) console.error("[resume:delete] file left in storage", old.data.storage_path, removed.error);
  return ok({ resume_id: resumeId });
}

export async function setPrimaryResume(client: SupabaseClient, candidateId: string, resumeId: string): Promise<Result<{ resume_id: string }>> {
  const old = await loadResume(client, candidateId, resumeId);
  if (!old.ok) return old;
  const { error } = await client.rpc("set_primary_resume", { p_resume_id: resumeId });
  if (error) return dbFail(error);
  return ok({ resume_id: resumeId });
}

/** Short-lived signed link (60 s) — files are never public. */
export async function resumeLink(client: SupabaseClient, candidateId: string, resumeId: string, download: boolean): Promise<Result<{ url: string }>> {
  const row = await loadResume(client, candidateId, resumeId);
  if (!row.ok) return row;
  const { data, error } = await client.storage
    .from(RESUME_BUCKET)
    .createSignedUrl(row.data.storage_path, 60, download ? { download: row.data.original_file_name } : undefined);
  if (error || !data) {
    console.error("[resume:link]", error);
    return fail(502, "Could not create a download link.");
  }
  return ok({ url: data.signedUrl });
}

/* ---------- Profile picture ---------- */

export async function uploadAvatar(client: SupabaseClient, candidateId: string, file: File): Promise<Result<{ path: string }>> {
  const check = checkAvatarFile(file);
  if ("error" in check) return fail(422, check.error, { file: [check.error] });
  const bytes = new Uint8Array(await file.arrayBuffer());
  if (!sniffImage(bytes, check.type)) return fail(422, "This doesn't look like a valid image", { file: ["Invalid image file"] });

  const { data: current, error: readErr } = await client.from("candidates").select("profile_picture_path").eq("candidate_id", candidateId).maybeSingle();
  if (readErr) return dbFail(readErr);
  if (!current) return fail(404, "Candidate not found.");

  const path = `${candidateId}/avatar-${randomUUID()}.${check.ext}`;
  const up = await client.storage.from(AVATAR_BUCKET).upload(path, bytes, { contentType: check.type, upsert: false });
  if (up.error) {
    console.error("[avatar:upload]", up.error);
    return fail(502, "The image could not be stored. Please try again.");
  }
  const { error } = await client.from("candidates").update({ profile_picture_path: path }).eq("candidate_id", candidateId);
  if (error) {
    await client.storage.from(AVATAR_BUCKET).remove([path]);
    return dbFail(error);
  }
  if (current.profile_picture_path) await client.storage.from(AVATAR_BUCKET).remove([current.profile_picture_path]);
  return ok({ path });
}

export async function removeAvatar(client: SupabaseClient, candidateId: string): Promise<Result<{ path: null }>> {
  const { data: current, error: readErr } = await client.from("candidates").select("profile_picture_path").eq("candidate_id", candidateId).maybeSingle();
  if (readErr) return dbFail(readErr);
  if (!current) return fail(404, "Candidate not found.");
  const { error } = await client.from("candidates").update({ profile_picture_path: null }).eq("candidate_id", candidateId);
  if (error) return dbFail(error);
  if (current.profile_picture_path) await client.storage.from(AVATAR_BUCKET).remove([current.profile_picture_path]);
  return ok({ path: null });
}
