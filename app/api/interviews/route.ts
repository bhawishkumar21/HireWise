import { jsonError } from "@/lib/api";
import { readJson } from "@/lib/applications/api";
import { isResponse, requireHrApi } from "@/lib/hr-auth";
import { interviewErrorResponse, scheduleInterview } from "@/lib/interviews/mutations";
import { scheduleInterviewSchema } from "@/lib/interviews/validation";
import { fieldErrorsOf } from "@/lib/validation";

/**
 * POST — schedule an interview for an application.
 * 409 { error, conflicts } when assigned interviewers (or the candidate) are
 * already booked; resend with allow_conflicts: true to keep the time anyway.
 */
export async function POST(request: Request) {
  const actor = await requireHrApi();
  if (isResponse(actor)) return actor;
  const json = await readJson(request);
  if (isResponse(json)) return json;
  const parsed = scheduleInterviewSchema.safeParse(json);
  if (!parsed.success) return jsonError(422, "Please fix the highlighted fields.", fieldErrorsOf(parsed.error));
  const r = await scheduleInterview(parsed.data, actor);
  return r.ok ? Response.json(r.data, { status: 201 }) : interviewErrorResponse(r, "interviews:schedule");
}
