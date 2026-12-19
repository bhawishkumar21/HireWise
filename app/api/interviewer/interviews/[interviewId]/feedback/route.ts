import { jsonError, postgresErrorResponse } from "@/lib/api";
import { readJson } from "@/lib/applications/api";
import { isUuid } from "@/lib/list-params";
import { requireInterviewerApi } from "@/lib/interviews/interviewer";
import { feedbackSchema } from "@/lib/interviews/validation";
import { sameOriginOr403 } from "@/lib/request-guard";
import { fieldErrorsOf } from "@/lib/validation";

/**
 * PUT — the signed-in interviewer creates or updates their own feedback.
 * Runs through the user's RLS-bound client: submit_interview_feedback()
 * resolves the interviewer from the session and checks the assignment.
 */
export async function PUT(request: Request, ctx: RouteContext<"/api/interviewer/interviews/[interviewId]/feedback">) {
  const refused = sameOriginOr403(request);
  if (refused) return refused;
  const session = await requireInterviewerApi();
  if (session instanceof Response) return session;
  const { interviewId } = await ctx.params;
  if (!isUuid(interviewId)) return jsonError(404, "Interview not found.");
  const json = await readJson(request);
  if (json instanceof Response) return json;
  const parsed = feedbackSchema.safeParse(json);
  if (!parsed.success) return jsonError(422, "Please fix the highlighted fields.", fieldErrorsOf(parsed.error));
  const f = parsed.data;
  const { data, error } = await session.client.rpc("submit_interview_feedback", {
    p_interview_id: interviewId,
    p_technical: f.technical_knowledge_rating,
    p_communication: f.communication_rating,
    p_problem_solving: f.problem_solving_rating,
    p_experience: f.experience_rating,
    p_overall: f.overall_rating,
    p_strengths: f.strengths,
    p_improvement_areas: f.improvement_areas,
    p_comments: f.comments,
    p_recommendation: f.recommendation,
    p_expected_updated_at: f.expected_updated_at,
  });
  if (error) {
    // Already submitted / changed elsewhere: tell the form to reload instead of overwriting.
    if (error.code === "HR409" && (error.hint === "feedback_exists" || error.hint === "feedback_stale")) {
      return Response.json({ error: error.message, conflict: error.hint }, { status: 409 });
    }
    return postgresErrorResponse(error, "interviewer:feedback");
  }
  return Response.json(data);
}
