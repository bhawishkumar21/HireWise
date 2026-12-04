import { recordAudit } from "@/lib/audit";
import { getSupabaseAdmin } from "@/lib/supabase/admin";
import { isResponse, requireHrApi } from "@/lib/hr-auth";
import type { NextRequest } from "next/server";
import { jsonError, mutationErrorResponse } from "@/lib/api";
import { changeJobStatus } from "@/lib/mutations/jobs";
import { jobActionSchema } from "@/lib/validation";

/**
 * POST /api/jobs/:jobId/status  { action: "publish" | "unpublish" | "close" | "archive" | "restore" }
 *
 *   publish    draft | closed          → published
 *   unpublish  published (no apps)     → draft
 *   close      published               → closed
 *   archive    draft | published | closed → archived
 *   restore    archived                → draft
 */
export async function POST(request: NextRequest, ctx: RouteContext<"/api/jobs/[jobId]/status">) {
  const actor = await requireHrApi();
  if (isResponse(actor)) return actor;
  const { jobId } = await ctx.params;
  let json: unknown;
  try {
    json = await request.json();
  } catch {
    return jsonError(400, "Expected a JSON body.");
  }

  const parsed = jobActionSchema.safeParse(json);
  if (!parsed.success) return jsonError(422, "Unknown job action.");

  const result = await changeJobStatus(jobId, parsed.data.action);
  if (!result.ok) return mutationErrorResponse(result, "jobs:status");
  const { data: job } = await getSupabaseAdmin().from("jobs").select("title, status").eq("job_id", jobId).maybeSingle();
  await recordAudit(actor, { category: "jobs", action: `job_${parsed.data.action}`, entityType: "job", entityId: jobId, metadata: { title: job?.title ?? null, status: job?.status ?? null } });
  return Response.json(result.data);
}
