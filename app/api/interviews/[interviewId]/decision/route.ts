import { jsonError } from "@/lib/api";
import { readJson } from "@/lib/applications/api";
import { isResponse, requireHrApi } from "@/lib/hr-auth";
import { interviewErrorResponse, recordDecision } from "@/lib/interviews/mutations";
import { decisionSchema } from "@/lib/interviews/validation";
import { fieldErrorsOf } from "@/lib/validation";

/**
 * POST { decision, reason?, rejection_category? } — HR's decision after a
 * completed interview. Selected / rejected move the application through
 * change_application_status(); the decision itself is recorded with the HR
 * user and time. Never triggered automatically.
 */
export async function POST(request: Request, ctx: RouteContext<"/api/interviews/[interviewId]/decision">) {
  const actor = await requireHrApi();
  if (isResponse(actor)) return actor;
  const { interviewId } = await ctx.params;
  const json = await readJson(request);
  if (isResponse(json)) return json;
  const parsed = decisionSchema.safeParse(json);
  if (!parsed.success) return jsonError(422, "Please fix the highlighted fields.", fieldErrorsOf(parsed.error));
  const r = await recordDecision(interviewId, parsed.data, actor);
  return r.ok ? Response.json(r.data) : interviewErrorResponse(r, "interviews:decision");
}
