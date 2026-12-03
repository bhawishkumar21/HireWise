import { jsonError, mutationErrorResponse } from "@/lib/api";
import { resumeLink } from "@/lib/candidates/mutations";
import { getAssignedResumeTarget, requireInterviewerApi } from "@/lib/interviews/interviewer";
import { getSupabaseAdmin } from "@/lib/supabase/admin";

/** GET [?download=1] — the application's resume, for interviewers assigned to this interview only. */
export async function GET(request: Request, ctx: RouteContext<"/api/interviewer/interviews/[interviewId]/resume">) {
  const session = await requireInterviewerApi();
  if (session instanceof Response) return session;
  const { interviewId } = await ctx.params;
  const target = await getAssignedResumeTarget(session, interviewId);
  if (!target) return jsonError(404, "Resume not found.");
  const download = new URL(request.url).searchParams.get("download") === "1";
  const r = await resumeLink(getSupabaseAdmin(), target.candidateId, target.resumeId, download);
  if (!r.ok) return mutationErrorResponse(r, "interviewer:resume");
  return new Response(null, { status: 302, headers: { Location: r.data.url, "Cache-Control": "no-store" } });
}
