import { jsonError } from "@/lib/api";
import { readJson } from "@/lib/applications/api";
import { isResponse, requireHrApi } from "@/lib/hr-auth";
import { checkConflicts, interviewErrorResponse } from "@/lib/interviews/mutations";
import { conflictCheckSchema } from "@/lib/interviews/validation";

/** POST — overlapping scheduled interviews for a proposed time and panel (read-only). */
export async function POST(request: Request) {
  const actor = await requireHrApi();
  if (isResponse(actor)) return actor;
  const json = await readJson(request);
  if (isResponse(json)) return json;
  const parsed = conflictCheckSchema.safeParse(json);
  if (!parsed.success) return jsonError(422, "Incomplete time or interviewer selection.");
  const r = await checkConflicts(parsed.data);
  return r.ok ? Response.json(r.data) : interviewErrorResponse(r, "interviews:conflicts");
}
