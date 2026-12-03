import { jsonError, mutationErrorResponse } from "@/lib/api";
import { readJson } from "@/lib/applications/api";
import { deleteNote, updateNote } from "@/lib/applications/mutations";
import { noteSchema } from "@/lib/applications/status";
import { isResponse, requireHrApi } from "@/lib/hr-auth";
import { fieldErrorsOf } from "@/lib/validation";

/** PATCH { content } — edit your own note. */
export async function PATCH(request: Request, ctx: RouteContext<"/api/pipeline/notes/[noteId]">) {
  const actor = await requireHrApi();
  if (isResponse(actor)) return actor;
  const { noteId } = await ctx.params;
  const json = await readJson(request);
  if (isResponse(json)) return json;
  const parsed = noteSchema.safeParse(json);
  if (!parsed.success) return jsonError(422, parsed.error.issues[0]?.message ?? "Invalid note.", fieldErrorsOf(parsed.error));
  const r = await updateNote(noteId, parsed.data.content, actor);
  return r.ok ? Response.json(r.data) : mutationErrorResponse(r, "pipeline:note:update");
}

/** DELETE — delete your own note. */
export async function DELETE(_req: Request, ctx: RouteContext<"/api/pipeline/notes/[noteId]">) {
  const actor = await requireHrApi();
  if (isResponse(actor)) return actor;
  const { noteId } = await ctx.params;
  const r = await deleteNote(noteId, actor);
  return r.ok ? Response.json(r.data) : mutationErrorResponse(r, "pipeline:note:delete");
}
