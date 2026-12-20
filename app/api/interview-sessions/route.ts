import { jsonError } from "@/lib/api";
import { readJson } from "@/lib/applications/api";
import { isResponse, requireHrApi } from "@/lib/hr-auth";
import { interviewErrorResponse, scheduleGroupInterview } from "@/lib/interviews/mutations";
import { scheduleGroupInterviewSchema } from "@/lib/interviews/validation";
import { fieldErrorsOf } from "@/lib/validation";

/**
 * POST — schedule ONE group interview session for several shortlisted
 * candidates of the same job (one shared meeting link). Every candidate gets
 * their own interview record, pipeline update and invitation e-mail.
 * 409 { error, conflicts } like POST /api/interviews; resend with allow_conflicts: true.
 */
export async function POST(request: Request) {
  const actor = await requireHrApi();
  if (isResponse(actor)) return actor;
  const json = await readJson(request);
  if (isResponse(json)) return json;
  const parsed = scheduleGroupInterviewSchema.safeParse(json);
  if (!parsed.success) return jsonError(422, "Please fix the highlighted fields.", fieldErrorsOf(parsed.error));
  const r = await scheduleGroupInterview(parsed.data, actor);
  return r.ok ? Response.json(r.data, { status: 201 }) : interviewErrorResponse(r, "interview-sessions:schedule");
}
