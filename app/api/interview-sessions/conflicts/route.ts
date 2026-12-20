import { jsonError } from "@/lib/api";
import { readJson } from "@/lib/applications/api";
import { isResponse, requireHrApi } from "@/lib/hr-auth";
import { checkGroupConflicts, interviewErrorResponse } from "@/lib/interviews/mutations";
import { groupConflictCheckSchema } from "@/lib/interviews/validation";

/** POST — overlapping interviews for a proposed group time, panel and candidates (read-only). The session's own rows are ignored. */
export async function POST(request: Request) {
  const actor = await requireHrApi();
  if (isResponse(actor)) return actor;
  const json = await readJson(request);
  if (isResponse(json)) return json;
  const parsed = groupConflictCheckSchema.safeParse(json);
  if (!parsed.success) return jsonError(422, "Incomplete time, candidate or interviewer selection.");
  const r = await checkGroupConflicts(parsed.data);
  return r.ok ? Response.json(r.data) : interviewErrorResponse(r, "interview-sessions:conflicts");
}
