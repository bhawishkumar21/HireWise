import { jsonError, mutationErrorResponse } from "@/lib/api";
import { runScreening } from "@/lib/ai/resume-screening";
import { isResponse, requireHrApi } from "@/lib/hr-auth";
import { isUuid } from "@/lib/list-params";
import { getSupabaseAdmin } from "@/lib/supabase/admin";

export const maxDuration = 300;

/**
 * POST — run AI screening for this application using the resume submitted
 * with it. Advisory only: the application's stage is never changed.
 */
export async function POST(_req: Request, ctx: RouteContext<"/api/pipeline/applications/[applicationId]/screen">) {
  const actor = await requireHrApi();
  if (isResponse(actor)) return actor;
  const { applicationId } = await ctx.params;
  if (!isUuid(applicationId)) return jsonError(404, "Application not found.");
  const { data: app } = await getSupabaseAdmin().from("applications").select("candidate_id, job_id, resume_id").eq("application_id", applicationId).maybeSingle();
  if (!app) return jsonError(404, "Application not found.");
  const r = await runScreening(app.candidate_id, app.job_id, app.resume_id, actor.id);
  return r.ok ? Response.json(r.data, { status: 201 }) : mutationErrorResponse(r, "pipeline:screen");
}
