import { jsonError } from "@/lib/api";
import { refreshMatches } from "@/lib/ai/resume-analysis";
import { getCandidateSession } from "@/lib/auth";
import { isUuid } from "@/lib/list-params";
import { sameOriginOr403 } from "@/lib/request-guard";

/**
 * POST /api/me/resume-analysis/:analysisId/matches — re-runs job matching for
 * one of the signed-in candidate's finished analyses against the current
 * open jobs. Another candidate's analysis id is answered with 404.
 */
export async function POST(request: Request, ctx: RouteContext<"/api/me/resume-analysis/[analysisId]/matches">) {
  const refused = sameOriginOr403(request);
  if (refused) return refused;
  const { analysisId } = await ctx.params;
  if (!isUuid(analysisId)) return jsonError(404, "Analysis not found.");
  const res = await getCandidateSession();
  if (!res.ok) return res.reason === "signed_out" ? jsonError(401, "Please sign in to continue.") : jsonError(409, res.message);
  const r = await refreshMatches(res.session, analysisId);
  if (!r.ok) return jsonError(r.status, r.error);
  return Response.json({ analysis_id: r.analysis_id, status: r.status, reused: r.reused });
}
