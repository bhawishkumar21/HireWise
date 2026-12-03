import { jsonError } from "@/lib/api";
import { readJson } from "@/lib/applications/api";
import { isResponse, requireHrApi } from "@/lib/hr-auth";
import { cancelInterview, interviewErrorResponse } from "@/lib/interviews/mutations";
import { cancelInterviewSchema } from "@/lib/interviews/validation";
import { fieldErrorsOf } from "@/lib/validation";

/** POST { reason } — cancels (never deletes) a scheduled interview. */
export async function POST(request: Request, ctx: RouteContext<"/api/interviews/[interviewId]/cancel">) {
  const actor = await requireHrApi();
  if (isResponse(actor)) return actor;
  const { interviewId } = await ctx.params;
  const json = await readJson(request);
  if (isResponse(json)) return json;
  const parsed = cancelInterviewSchema.safeParse(json);
  if (!parsed.success) return jsonError(422, parsed.error.issues[0]?.message ?? "Give a cancellation reason.", fieldErrorsOf(parsed.error));
  const r = await cancelInterview(interviewId, parsed.data.reason, actor);
  return r.ok ? Response.json(r.data) : interviewErrorResponse(r, "interviews:cancel");
}
