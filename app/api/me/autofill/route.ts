import { z } from "zod";
import { jsonError } from "@/lib/api";
import { startAutofill } from "@/lib/ai/autofill";
import { getCandidateSession } from "@/lib/auth";
import { readJson, sameOriginOr403 } from "@/lib/request-guard";

const schema = z.object({ resume_id: z.uuid({ error: "Choose a resume" }) }).strict();

/**
 * POST /api/me/autofill { resume_id } — the signed-in candidate asks the AI to
 * read one of THEIR resumes. Returns the extracted details for review; nothing
 * is saved to the profile here. The candidate id comes from the session only.
 */
export async function POST(request: Request) {
  const refused = sameOriginOr403(request);
  if (refused) return refused;
  const res = await getCandidateSession();
  if (!res.ok) return res.reason === "signed_out" ? jsonError(401, "Please sign in to continue.") : jsonError(409, res.message);
  const json = await readJson(request);
  if (json instanceof Response) return json;
  const parsed = schema.safeParse(json);
  if (!parsed.success) return jsonError(422, "Choose a resume.");
  const r = await startAutofill(res.session, parsed.data.resume_id);
  if (!r.ok) return jsonError(r.status, r.error);
  return Response.json({ parsing_id: r.parsing_id, file_name: r.file_name, extracted: r.extracted, reused: r.reused });
}
