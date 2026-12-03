import { jsonError, mutationErrorResponse } from "@/lib/api";
import { readJson } from "@/lib/applications/api";
import { assignApplication } from "@/lib/applications/mutations";
import { getApplicationDetail } from "@/lib/applications/queries";
import { assignSchema } from "@/lib/applications/status";
import { isResponse, requireHrApi } from "@/lib/hr-auth";

/** GET — full application detail for HR (includes notes and history). */
export async function GET(_req: Request, ctx: RouteContext<"/api/pipeline/applications/[applicationId]">) {
  const actor = await requireHrApi();
  if (isResponse(actor)) return actor;
  const { applicationId } = await ctx.params;
  try {
    const detail = await getApplicationDetail(applicationId);
    return detail ? Response.json(detail) : jsonError(404, "Application not found.");
  } catch (err) {
    console.error("[pipeline:detail]", err);
    return jsonError(500, "Could not load the application.");
  }
}

/** PATCH { assigned_to: uuid | null } — assign the application to an HR user. */
export async function PATCH(request: Request, ctx: RouteContext<"/api/pipeline/applications/[applicationId]">) {
  const actor = await requireHrApi();
  if (isResponse(actor)) return actor;
  const { applicationId } = await ctx.params;
  const json = await readJson(request);
  if (isResponse(json)) return json;
  const parsed = assignSchema.safeParse(json);
  if (!parsed.success) return jsonError(422, "Choose a valid HR user.");
  const r = await assignApplication(applicationId, parsed.data.assigned_to, actor);
  return r.ok ? Response.json(r.data) : mutationErrorResponse(r, "pipeline:assign");
}
