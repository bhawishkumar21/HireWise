import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { jsonError, mutationErrorResponse } from "@/lib/api";
import { getCandidateSession } from "@/lib/auth";
import { requireHrApi } from "@/lib/hr-auth";
import { isUuid } from "@/lib/list-params";
import { getSupabaseAdmin } from "@/lib/supabase/admin";
import { fieldErrorsOf } from "@/lib/validation";
import * as m from "./mutations";
import { getCandidateProfile } from "./queries";
import { LIST_SECTIONS, type ListSection } from "./types";
import { hrPersonalInfoSchema, personalInfoSchema, SECTION_SCHEMAS, summarySchema } from "./validation";

/**
 * Shared route-handler logic for the HR API (/api/candidates/:id/...) and the
 * candidate self-service API (/api/me/...). Only the scope differs:
 *   hr    → service client, candidate id from the URL
 *   self  → the user's RLS-bound client, candidate id from the session ONLY
 */
export interface Scope {
  client: SupabaseClient;
  candidateId: string;
  actor: "hr" | "candidate";
}

export async function hrScope(candidateId: string): Promise<Scope | Response> {
  const actor = await requireHrApi();
  if (actor instanceof Response) return actor;
  if (!isUuid(candidateId)) return jsonError(404, "Candidate not found.");
  return { client: getSupabaseAdmin(), candidateId, actor: "hr" };
}

export async function selfScope(): Promise<Scope | Response> {
  const res = await getCandidateSession();
  if (!res.ok) {
    return res.reason === "signed_out" ? jsonError(401, "Please sign in to continue.") : jsonError(409, res.message);
  }
  return { client: res.session.client, candidateId: res.session.candidateId, actor: "candidate" };
}

const isResponse = (x: unknown): x is Response => x instanceof Response;

async function readJson(request: Request): Promise<unknown | Response> {
  try {
    return await request.json();
  } catch {
    return jsonError(400, "Expected a JSON body.");
  }
}

async function readFile(request: Request): Promise<{ file: File; form: FormData } | Response> {
  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return jsonError(400, "Expected multipart/form-data.");
  }
  const file = form.get("file");
  if (!(file instanceof File)) return jsonError(422, "Choose a file to upload.", { file: ["Choose a file to upload"] });
  return { file, form };
}

function sectionOf(raw: string): ListSection | null {
  return (LIST_SECTIONS as readonly string[]).includes(raw) ? (raw as ListSection) : null;
}

/* ---------- Profile ---------- */

export async function getProfile(scopeP: Promise<Scope | Response>) {
  const scope = await scopeP;
  if (isResponse(scope)) return scope;
  try {
    const profile = await getCandidateProfile(scope.client, scope.candidateId);
    return profile ? Response.json({ profile }) : jsonError(404, "Candidate not found.");
  } catch (err) {
    console.error("[candidate:get]", err);
    return jsonError(500, "Could not load the profile.");
  }
}

/** PATCH { part: "personal" | "summary", ...fields } */
export async function patchProfile(scopeP: Promise<Scope | Response>, request: Request) {
  const scope = await scopeP;
  if (isResponse(scope)) return scope;
  const body = await readJson(request);
  if (isResponse(body)) return body;
  const { part, ...fields } = (body ?? {}) as { part?: string } & Record<string, unknown>;

  if (part === "personal") {
    const schema = scope.actor === "hr" ? hrPersonalInfoSchema : personalInfoSchema;
    const parsed = schema.safeParse(fields);
    if (!parsed.success) return jsonError(422, "Please fix the highlighted fields.", fieldErrorsOf(parsed.error));
    const r = await m.updatePersonalInfo(scope.client, scope.candidateId, parsed.data);
    return r.ok ? Response.json(r.data) : mutationErrorResponse(r, "candidate:personal");
  }
  if (part === "summary") {
    const parsed = summarySchema.safeParse(fields);
    if (!parsed.success) return jsonError(422, "Please fix the highlighted fields.", fieldErrorsOf(parsed.error));
    const r = await m.updateSummary(scope.client, scope.candidateId, parsed.data);
    return r.ok ? Response.json(r.data) : mutationErrorResponse(r, "candidate:summary");
  }
  return jsonError(422, 'part must be "personal" or "summary".');
}

/* ---------- Sections ---------- */

export async function createItem(scopeP: Promise<Scope | Response>, rawSection: string, request: Request) {
  const scope = await scopeP;
  if (isResponse(scope)) return scope;
  const section = sectionOf(rawSection);
  if (!section) return jsonError(404, "Unknown profile section.");
  const body = await readJson(request);
  if (isResponse(body)) return body;
  const parsed = SECTION_SCHEMAS[section].safeParse(body);
  if (!parsed.success) return jsonError(422, "Please fix the highlighted fields.", fieldErrorsOf(parsed.error));
  const r = await m.createSectionItem(scope.client, scope.candidateId, section, parsed.data as Record<string, unknown>);
  return r.ok ? Response.json(r.data, { status: 201 }) : mutationErrorResponse(r, `candidate:${section}:create`);
}

export async function updateItem(scopeP: Promise<Scope | Response>, rawSection: string, itemId: string, request: Request) {
  const scope = await scopeP;
  if (isResponse(scope)) return scope;
  const section = sectionOf(rawSection);
  if (!section || !isUuid(itemId)) return jsonError(404, "Record not found.");
  const body = await readJson(request);
  if (isResponse(body)) return body;
  const parsed = SECTION_SCHEMAS[section].safeParse(body);
  if (!parsed.success) return jsonError(422, "Please fix the highlighted fields.", fieldErrorsOf(parsed.error));
  const r = await m.updateSectionItem(scope.client, scope.candidateId, section, itemId, parsed.data as Record<string, unknown>);
  return r.ok ? Response.json(r.data) : mutationErrorResponse(r, `candidate:${section}:update`);
}

export async function deleteItem(scopeP: Promise<Scope | Response>, rawSection: string, itemId: string) {
  const scope = await scopeP;
  if (isResponse(scope)) return scope;
  const section = sectionOf(rawSection);
  if (!section || !isUuid(itemId)) return jsonError(404, "Record not found.");
  const r = await m.deleteSectionItem(scope.client, scope.candidateId, section, itemId);
  return r.ok ? Response.json(r.data) : mutationErrorResponse(r, `candidate:${section}:delete`);
}

/* ---------- Resumes ---------- */

/** POST multipart { file, primary?: "true" } */
export async function uploadResume(scopeP: Promise<Scope | Response>, request: Request) {
  const scope = await scopeP;
  if (isResponse(scope)) return scope;
  const input = await readFile(request);
  if (isResponse(input)) return input;
  const r = await m.uploadResume(scope.client, scope.candidateId, input.file, input.form.get("primary") === "true");
  return r.ok ? Response.json(r.data, { status: 201 }) : mutationErrorResponse(r, "resume:upload");
}

/** POST multipart { file } — replace this version with a new file. */
export async function replaceResume(scopeP: Promise<Scope | Response>, resumeId: string, request: Request) {
  const scope = await scopeP;
  if (isResponse(scope)) return scope;
  if (!isUuid(resumeId)) return jsonError(404, "Resume not found.");
  const input = await readFile(request);
  if (isResponse(input)) return input;
  const r = await m.replaceResume(scope.client, scope.candidateId, resumeId, input.file);
  return r.ok ? Response.json(r.data) : mutationErrorResponse(r, "resume:replace");
}

/** PATCH { primary: true } */
export async function makePrimary(scopeP: Promise<Scope | Response>, resumeId: string, request: Request) {
  const scope = await scopeP;
  if (isResponse(scope)) return scope;
  if (!isUuid(resumeId)) return jsonError(404, "Resume not found.");
  const body = await readJson(request);
  if (isResponse(body)) return body;
  if ((body as { primary?: unknown })?.primary !== true) return jsonError(422, "Only { primary: true } is supported.");
  const r = await m.setPrimaryResume(scope.client, scope.candidateId, resumeId);
  return r.ok ? Response.json(r.data) : mutationErrorResponse(r, "resume:primary");
}

export async function deleteResume(scopeP: Promise<Scope | Response>, resumeId: string) {
  const scope = await scopeP;
  if (isResponse(scope)) return scope;
  if (!isUuid(resumeId)) return jsonError(404, "Resume not found.");
  const r = await m.deleteResume(scope.client, scope.candidateId, resumeId);
  return r.ok ? Response.json(r.data) : mutationErrorResponse(r, "resume:delete");
}

/** GET ?download=1 → 302 to a 60-second signed URL. */
export async function resumeFile(scopeP: Promise<Scope | Response>, resumeId: string, request: Request) {
  const scope = await scopeP;
  if (isResponse(scope)) return scope;
  if (!isUuid(resumeId)) return jsonError(404, "Resume not found.");
  const download = new URL(request.url).searchParams.get("download") === "1";
  const r = await m.resumeLink(scope.client, scope.candidateId, resumeId, download);
  if (!r.ok) return mutationErrorResponse(r, "resume:link");
  return new Response(null, { status: 302, headers: { Location: r.data.url, "Cache-Control": "no-store" } });
}

/* ---------- Avatar ---------- */

export async function uploadAvatar(scopeP: Promise<Scope | Response>, request: Request) {
  const scope = await scopeP;
  if (isResponse(scope)) return scope;
  const input = await readFile(request);
  if (isResponse(input)) return input;
  const r = await m.uploadAvatar(scope.client, scope.candidateId, input.file);
  return r.ok ? Response.json(r.data) : mutationErrorResponse(r, "avatar:upload");
}

export async function removeAvatar(scopeP: Promise<Scope | Response>) {
  const scope = await scopeP;
  if (isResponse(scope)) return scope;
  const r = await m.removeAvatar(scope.client, scope.candidateId);
  return r.ok ? Response.json(r.data) : mutationErrorResponse(r, "avatar:remove");
}
