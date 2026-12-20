import { z } from "zod";
import { jsonError } from "@/lib/api";
import { analyzeResume } from "@/lib/ai/resume-analysis";
import { getCandidateSession } from "@/lib/auth";
import { readJson, sameOriginOr403 } from "@/lib/request-guard";

const schema = z.object({ resume_id: z.uuid({ error: "Choose a resume" }), force: z.boolean().default(false) }).strict();

/**
 * POST /api/me/resume-analysis { resume_id, force? } — the signed-in candidate
 * analyses one of THEIR resumes (quality report + job matches). Without
 * `force`, an up-to-date analysis of the same resume version is reused (no AI
 * call). The candidate id always comes from the session.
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
  const r = await analyzeResume(res.session, parsed.data.resume_id, parsed.data.force);
  if (!r.ok) return jsonError(r.status, r.error);
  return Response.json({ analysis_id: r.analysis_id, status: r.status, reused: r.reused });
}
