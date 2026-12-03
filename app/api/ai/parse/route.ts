import { isResponse, requireHrApi } from "@/lib/hr-auth";
import { z } from "zod";
import { jsonError, mutationErrorResponse } from "@/lib/api";
import { parseResume } from "@/lib/ai/resume-parser";

export const maxDuration = 300; // up to 3 Gemini attempts

const bodySchema = z.object({ resume_id: z.uuid(), force: z.boolean().default(false) });

/**
 * POST /api/ai/parse { resume_id, force? } — HR starts (or retries) AI parsing
 * of one stored resume version. Results wait for HR review; nothing is applied
 * to the profile here.
 */
export async function POST(request: Request) {
  const actor = await requireHrApi();
  if (isResponse(actor)) return actor;
  let json: unknown;
  try {
    json = await request.json();
  } catch {
    return jsonError(400, "Expected a JSON body.");
  }
  const parsed = bodySchema.safeParse(json);
  if (!parsed.success) return jsonError(422, "resume_id must be a valid id.");
  const r = await parseResume(parsed.data.resume_id, parsed.data.force);
  return r.ok ? Response.json(r.data, { status: 201 }) : mutationErrorResponse(r, "ai:parse");
}
