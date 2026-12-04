import { recordAudit } from "@/lib/audit";
import { isResponse, requireHrApi } from "@/lib/hr-auth";
import type { NextRequest } from "next/server";
import { jsonError, mutationErrorResponse } from "@/lib/api";
import { deleteJob, updateJob } from "@/lib/mutations/jobs";
import { getJob } from "@/lib/queries/jobs";
import { fieldErrorsOf, updateJobSchema } from "@/lib/validation";

/** GET /api/jobs/:jobId — full job record. */
export async function GET(_request: NextRequest, ctx: RouteContext<"/api/jobs/[jobId]">) {
  const actor = await requireHrApi();
  if (isResponse(actor)) return actor;
  const { jobId } = await ctx.params;
  try {
    const job = await getJob(jobId);
    return job ? Response.json({ job }) : jsonError(404, "Job not found.");
  } catch (err) {
    console.error("[jobs:get-one]", err);
    return jsonError(500, "Could not load the job.");
  }
}

/** PATCH /api/jobs/:jobId — replace the editable fields (status changes use /status). */
export async function PATCH(request: NextRequest, ctx: RouteContext<"/api/jobs/[jobId]">) {
  const actor = await requireHrApi();
  if (isResponse(actor)) return actor;
  const { jobId } = await ctx.params;
  let json: unknown;
  try {
    json = await request.json();
  } catch {
    return jsonError(400, "Expected a JSON body.");
  }

  const parsed = updateJobSchema.safeParse(json);
  if (!parsed.success) {
    return jsonError(422, "Please fix the highlighted fields.", fieldErrorsOf(parsed.error));
  }

  const result = await updateJob(jobId, parsed.data);
  if (!result.ok) return mutationErrorResponse(result, "jobs:update");
  await recordAudit(actor, { category: "jobs", action: "job_updated", entityType: "job", entityId: jobId, metadata: { title: parsed.data.title } });
  return Response.json(result.data);
}

/** DELETE /api/jobs/:jobId — drafts without applications only. */
export async function DELETE(_request: NextRequest, ctx: RouteContext<"/api/jobs/[jobId]">) {
  const actor = await requireHrApi();
  if (isResponse(actor)) return actor;
  const { jobId } = await ctx.params;
  const result = await deleteJob(jobId);
  if (!result.ok) return mutationErrorResponse(result, "jobs:delete");
  await recordAudit(actor, { category: "jobs", action: "job_deleted", entityType: "job", entityId: jobId });
  return Response.json(result.data);
}
