import { jsonError } from "@/lib/api";
import { readJson } from "@/lib/applications/api";
import { isResponse, requireHrApi } from "@/lib/hr-auth";
import { createInterviewer, interviewErrorResponse } from "@/lib/interviews/mutations";
import { interviewerSchema } from "@/lib/interviews/validation";
import { fieldErrorsOf } from "@/lib/validation";

/** POST { full_name, email, designation?, department_id?, is_active? } — adds an interviewer (HR only). */
export async function POST(request: Request) {
  const actor = await requireHrApi();
  if (isResponse(actor)) return actor;
  const json = await readJson(request);
  if (isResponse(json)) return json;
  const parsed = interviewerSchema.safeParse(json);
  if (!parsed.success) return jsonError(422, "Please fix the highlighted fields.", fieldErrorsOf(parsed.error));
  const r = await createInterviewer(parsed.data, actor);
  return r.ok ? Response.json(r.data, { status: 201 }) : interviewErrorResponse(r, "interviewers:create");
}
