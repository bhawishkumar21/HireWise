import { jsonError } from "@/lib/api";
import { readJson } from "@/lib/applications/api";
import { isResponse, requireHrApi } from "@/lib/hr-auth";
import { interviewErrorResponse, updateInterviewer } from "@/lib/interviews/mutations";
import { interviewerSchema } from "@/lib/interviews/validation";
import { fieldErrorsOf } from "@/lib/validation";

/** PATCH — edit an interviewer or (de)activate them. Interviewers are never deleted. */
export async function PATCH(request: Request, ctx: RouteContext<"/api/interviewers/[interviewerId]">) {
  const actor = await requireHrApi();
  if (isResponse(actor)) return actor;
  const { interviewerId } = await ctx.params;
  const json = await readJson(request);
  if (isResponse(json)) return json;
  const parsed = interviewerSchema.safeParse(json);
  if (!parsed.success) return jsonError(422, "Please fix the highlighted fields.", fieldErrorsOf(parsed.error));
  const r = await updateInterviewer(interviewerId, parsed.data);
  return r.ok ? Response.json(r.data) : interviewErrorResponse(r, "interviewers:update");
}
