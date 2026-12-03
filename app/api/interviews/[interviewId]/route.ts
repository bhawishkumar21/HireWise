import { jsonError } from "@/lib/api";
import { readJson } from "@/lib/applications/api";
import { isResponse, requireHrApi } from "@/lib/hr-auth";
import { interviewErrorResponse, updateInterview } from "@/lib/interviews/mutations";
import { updateInterviewSchema } from "@/lib/interviews/validation";
import { fieldErrorsOf } from "@/lib/validation";

/**
 * PATCH — edit or reschedule a scheduled interview. Changing the time,
 * format, link, location or panel counts as a reschedule and needs a reason;
 * the previous values are kept in interview_history.
 */
export async function PATCH(request: Request, ctx: RouteContext<"/api/interviews/[interviewId]">) {
  const actor = await requireHrApi();
  if (isResponse(actor)) return actor;
  const { interviewId } = await ctx.params;
  const json = await readJson(request);
  if (isResponse(json)) return json;
  const parsed = updateInterviewSchema.safeParse(json);
  if (!parsed.success) return jsonError(422, "Please fix the highlighted fields.", fieldErrorsOf(parsed.error));
  const r = await updateInterview(interviewId, parsed.data, actor);
  return r.ok ? Response.json(r.data) : interviewErrorResponse(r, "interviews:update");
}
