import { jsonError } from "@/lib/api";
import { readJson } from "@/lib/applications/api";
import { recordAudit } from "@/lib/audit";
import { isResponse, requireHrApi } from "@/lib/hr-auth";
import { interviewErrorResponse, updateInterviewer } from "@/lib/interviews/mutations";
import { interviewerSchema } from "@/lib/interviews/validation";
import { sameOriginOr403 } from "@/lib/request-guard";
import { fieldErrorsOf } from "@/lib/validation";

/**
 * PATCH — edit an interviewer or (de)activate them. Interviewers are never
 * deleted. Deactivation takes effect on the interviewer's next request: the
 * database (current_interviewer_id) stops resolving their access.
 */
export async function PATCH(request: Request, ctx: RouteContext<"/api/interviewers/[interviewerId]">) {
  const refused = sameOriginOr403(request);
  if (refused) return refused;
  const actor = await requireHrApi();
  if (isResponse(actor)) return actor;
  const { interviewerId } = await ctx.params;
  const json = await readJson(request);
  if (isResponse(json)) return json;
  const parsed = interviewerSchema.safeParse(json);
  if (!parsed.success) return jsonError(422, "Please fix the highlighted fields.", fieldErrorsOf(parsed.error));
  const r = await updateInterviewer(interviewerId, parsed.data);
  if (!r.ok) return interviewErrorResponse(r, "interviewers:update");
  if (r.data.wasActive !== parsed.data.is_active) {
    await recordAudit(actor, { category: "users", action: parsed.data.is_active ? "interviewer_reactivated" : "interviewer_deactivated", entityType: "interviewer", entityId: interviewerId, metadata: { name: parsed.data.full_name } });
  }
  return Response.json({ interviewer_id: r.data.interviewer_id });
}
