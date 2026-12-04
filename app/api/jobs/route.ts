import { recordAudit } from "@/lib/audit";
import { isResponse, requireHrApi } from "@/lib/hr-auth";
import type { NextRequest } from "next/server";
import { jsonError, mutationErrorResponse } from "@/lib/api";
import { createJob } from "@/lib/mutations/jobs";
import { listJobsPage, parseJobListParams } from "@/lib/queries/jobs";
import type { CreateJobResponse } from "@/lib/types";
import { createJobSchema, fieldErrorsOf } from "@/lib/validation";

/**
 * GET /api/jobs?q=&status=&department=&type=&location=&sort=&page=
 * Paginated job list (same filters as the HR jobs page).
 */
export async function GET(request: NextRequest) {
  const actor = await requireHrApi();
  if (isResponse(actor)) return actor;
  const params = parseJobListParams(Object.fromEntries(request.nextUrl.searchParams));
  try {
    return Response.json(await listJobsPage(params));
  } catch (err) {
    console.error("[jobs:get]", err);
    return jsonError(500, "Could not load jobs.");
  }
}

/**
 * POST /api/jobs  (application/json) — create a job as draft or published.
 * Body: see createJobSchema in lib/validation.ts.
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

  const parsed = createJobSchema.safeParse(json);
  if (!parsed.success) {
    return jsonError(422, "Please fix the highlighted fields.", fieldErrorsOf(parsed.error));
  }

  const result = await createJob(parsed.data, actor.id);
  if (!result.ok) return mutationErrorResponse(result, "jobs:create");

  await recordAudit(actor, { category: "jobs", action: "job_created", entityType: "job", entityId: result.data.job_id, metadata: { title: parsed.data.title, status: parsed.data.status } });
  const body: CreateJobResponse = { job_id: result.data.job_id };
  return Response.json(body, { status: 201 });
}
