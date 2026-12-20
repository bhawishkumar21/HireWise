import { jsonError } from "@/lib/api";
import { readJson } from "@/lib/applications/api";
import { isResponse, requireHrApi } from "@/lib/hr-auth";
import { cancelGroupInterview, interviewErrorResponse } from "@/lib/interviews/mutations";
import { cancelInterviewSchema } from "@/lib/interviews/validation";
import { fieldErrorsOf } from "@/lib/validation";

/** POST { reason } — cancels (never deletes) every still-scheduled candidate of a group session. */
export async function POST(request: Request, ctx: RouteContext<"/api/interview-sessions/[sessionId]/cancel">) {
  const actor = await requireHrApi();
  if (isResponse(actor)) return actor;
  const { sessionId } = await ctx.params;
  const json = await readJson(request);
  if (isResponse(json)) return json;
  const parsed = cancelInterviewSchema.safeParse(json);
  if (!parsed.success) return jsonError(422, parsed.error.issues[0]?.message ?? "Give a cancellation reason.", fieldErrorsOf(parsed.error));
  const r = await cancelGroupInterview(sessionId, parsed.data.reason, actor);
  return r.ok ? Response.json(r.data) : interviewErrorResponse(r, "interview-sessions:cancel");
}
