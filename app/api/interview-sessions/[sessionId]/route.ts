import { jsonError } from "@/lib/api";
import { readJson } from "@/lib/applications/api";
import { isResponse, requireHrApi } from "@/lib/hr-auth";
import { interviewErrorResponse, updateGroupInterview } from "@/lib/interviews/mutations";
import { updateGroupInterviewSchema } from "@/lib/interviews/validation";
import { fieldErrorsOf } from "@/lib/validation";

/**
 * PATCH — edit or reschedule a group session. Applies to every candidate who
 * is still scheduled; changing the time, format, link, location or panel is a
 * reschedule and needs a reason (kept in each candidate's interview history).
 */
export async function PATCH(request: Request, ctx: RouteContext<"/api/interview-sessions/[sessionId]">) {
  const actor = await requireHrApi();
  if (isResponse(actor)) return actor;
  const { sessionId } = await ctx.params;
  const json = await readJson(request);
  if (isResponse(json)) return json;
  const parsed = updateGroupInterviewSchema.safeParse(json);
  if (!parsed.success) return jsonError(422, "Please fix the highlighted fields.", fieldErrorsOf(parsed.error));
  const r = await updateGroupInterview(sessionId, parsed.data, actor);
  return r.ok ? Response.json(r.data) : interviewErrorResponse(r, "interview-sessions:update");
}
