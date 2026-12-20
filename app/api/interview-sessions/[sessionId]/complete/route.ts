import { jsonError } from "@/lib/api";
import { readJson } from "@/lib/applications/api";
import { isResponse, requireHrApi } from "@/lib/hr-auth";
import { completeGroupInterview, interviewErrorResponse } from "@/lib/interviews/mutations";
import { completeInterviewSchema } from "@/lib/interviews/validation";
import { fieldErrorsOf } from "@/lib/validation";

/** POST { note? } — marks every still-scheduled candidate of a started group session as completed. */
export async function POST(request: Request, ctx: RouteContext<"/api/interview-sessions/[sessionId]/complete">) {
  const actor = await requireHrApi();
  if (isResponse(actor)) return actor;
  const { sessionId } = await ctx.params;
  const json = await readJson(request);
  if (isResponse(json)) return json;
  const parsed = completeInterviewSchema.safeParse(json);
  if (!parsed.success) return jsonError(422, parsed.error.issues[0]?.message ?? "Invalid note.", fieldErrorsOf(parsed.error));
  const r = await completeGroupInterview(sessionId, parsed.data.note, actor);
  return r.ok ? Response.json(r.data) : interviewErrorResponse(r, "interview-sessions:complete");
}
