import { jsonError, mutationErrorResponse } from "@/lib/api";
import { readJson } from "@/lib/applications/api";
import { addNote } from "@/lib/applications/mutations";
import { noteSchema } from "@/lib/applications/status";
import { isResponse, requireHrApi } from "@/lib/hr-auth";
import { fieldErrorsOf } from "@/lib/validation";

/** POST { content } — add an internal HR note (never visible to candidates). */
export async function POST(request: Request, ctx: RouteContext<"/api/pipeline/applications/[applicationId]/notes">) {
  const actor = await requireHrApi();
  if (isResponse(actor)) return actor;
  const { applicationId } = await ctx.params;
  const json = await readJson(request);
  if (isResponse(json)) return json;
  const parsed = noteSchema.safeParse(json);
  if (!parsed.success) return jsonError(422, parsed.error.issues[0]?.message ?? "Invalid note.", fieldErrorsOf(parsed.error));
  const r = await addNote(applicationId, parsed.data.content, actor);
  return r.ok ? Response.json(r.data, { status: 201 }) : mutationErrorResponse(r, "pipeline:note:add");
}
