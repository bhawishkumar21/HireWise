import "server-only";
import type { PostgrestError } from "@supabase/supabase-js";
import type { HrActor } from "@/lib/hr-auth";
import { isUuid } from "@/lib/list-params";
import type { MutationResult } from "@/lib/mutations/jobs";
import { queueEmailDispatch } from "@/lib/notifications/service";
import { getSupabaseAdmin } from "@/lib/supabase/admin";
import type { ApplicationStatus } from "@/lib/types";
import type { StatusChangeInput } from "./status";

/*
 * Pipeline writes. Status changes go through change_application_status(),
 * which updates the application, writes the immutable history row and the
 * rejection record in one transaction and enforces the stage rules.
 */

type Result<T> = MutationResult<T>;
const ok = <T>(data: T): Result<T> => ({ ok: true, data });
const fail = (status: number, error: string, fieldErrors?: Record<string, string[]>) => ({ ok: false, status, error, fieldErrors }) as const;
const dbFail = (dbError: PostgrestError) => ({ ok: false, status: 0, error: "", dbError }) as const;

export interface StatusChangeResult {
  application_id: string;
  old_status: ApplicationStatus;
  status: ApplicationStatus;
}

export async function changeApplicationStatus(applicationId: string, input: StatusChangeInput, actor: HrActor): Promise<Result<StatusChangeResult>> {
  if (!isUuid(applicationId)) return fail(404, "Application not found.");
  const { data, error } = await getSupabaseAdmin().rpc("change_application_status", {
    p_application_id: applicationId,
    p_new_status: input.status,
    p_actor: actor.id,
    p_note: input.note || null,
    p_rejection_category: input.rejection?.category ?? null,
    p_rejection_reason: input.rejection?.reason ?? null,
    p_override: input.override,
  });
  if (error) return dbFail(error);
  queueEmailDispatch(); // shortlisted / rejected / selected e-mails were queued in the same transaction
  return ok(data as StatusChangeResult);
}

export async function assignApplication(applicationId: string, assignee: string | null, actor: HrActor): Promise<Result<{ assigned_to: string | null }>> {
  if (!isUuid(applicationId)) return fail(404, "Application not found.");
  const { error } = await getSupabaseAdmin().rpc("assign_application", { p_application_id: applicationId, p_assignee: assignee, p_actor: actor.id });
  if (error) return dbFail(error);
  return ok({ assigned_to: assignee });
}

/* ---------- Notes (HR only; authors manage their own) ---------- */

export async function addNote(applicationId: string, content: string, actor: HrActor): Promise<Result<{ note_id: string }>> {
  if (!isUuid(applicationId)) return fail(404, "Application not found.");
  const db = getSupabaseAdmin();
  const { data: app } = await db.from("applications").select("application_id").eq("application_id", applicationId).maybeSingle();
  if (!app) return fail(404, "Application not found.");
  const { data, error } = await db
    .from("application_notes")
    .insert({ application_id: applicationId, author_id: actor.id, author_name: actor.fullName || actor.email, note_content: content })
    .select("note_id")
    .single();
  if (error) return dbFail(error);
  return ok({ note_id: data.note_id as string });
}

async function ownNote(noteId: string, actor: HrActor): Promise<Result<{ note_id: string }>> {
  if (!isUuid(noteId)) return fail(404, "Note not found.");
  const { data, error } = await getSupabaseAdmin().from("application_notes").select("note_id, author_id").eq("note_id", noteId).maybeSingle();
  if (error) return dbFail(error);
  if (!data) return fail(404, "Note not found.");
  if (data.author_id !== actor.id) return fail(403, "You can only change notes you wrote.");
  return ok({ note_id: noteId });
}

export async function updateNote(noteId: string, content: string, actor: HrActor): Promise<Result<{ note_id: string }>> {
  const own = await ownNote(noteId, actor);
  if (!own.ok) return own;
  const { error } = await getSupabaseAdmin().from("application_notes").update({ note_content: content }).eq("note_id", noteId).eq("author_id", actor.id);
  if (error) return dbFail(error);
  return own;
}

export async function deleteNote(noteId: string, actor: HrActor): Promise<Result<{ note_id: string }>> {
  const own = await ownNote(noteId, actor);
  if (!own.ok) return own;
  const { error } = await getSupabaseAdmin().from("application_notes").delete().eq("note_id", noteId).eq("author_id", actor.id);
  if (error) return dbFail(error);
  return own;
}
