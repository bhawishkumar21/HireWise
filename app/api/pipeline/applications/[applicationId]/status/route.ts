import { jsonError, mutationErrorResponse } from "@/lib/api";
import { readJson } from "@/lib/applications/api";
import { changeApplicationStatus } from "@/lib/applications/mutations";
import { statusChangeSchema } from "@/lib/applications/status";
import { isResponse, requireHrApi } from "@/lib/hr-auth";
import { fieldErrorsOf } from "@/lib/validation";

/**
 * POST { status, note?, override?, rejection?: { category, reason } }
 * Moves an application to another stage. The database function updates the
 * application and appends the history row atomically.
 */
export async function POST(request: Request, ctx: RouteContext<"/api/pipeline/applications/[applicationId]/status">) {
  const actor = await requireHrApi();
  if (isResponse(actor)) return actor;
  const { applicationId } = await ctx.params;
  const json = await readJson(request);
  if (isResponse(json)) return json;
  const parsed = statusChangeSchema.safeParse(json);
  if (!parsed.success) return jsonError(422, parsed.error.issues[0]?.message ?? "Invalid status change.", fieldErrorsOf(parsed.error));
  const r = await changeApplicationStatus(applicationId, parsed.data, actor);
  return r.ok ? Response.json(r.data) : mutationErrorResponse(r, "pipeline:status");
}
