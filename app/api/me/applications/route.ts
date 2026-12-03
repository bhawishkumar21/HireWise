import { jsonError, postgresErrorResponse } from "@/lib/api";
import { isResponse, readJson } from "@/lib/applications/api";
import { applySchema } from "@/lib/applications/status";
import { selfScope } from "@/lib/candidates/api-handlers";
import { queueEmailDispatch } from "@/lib/notifications/service";
import { fieldErrorsOf } from "@/lib/validation";

/** GET /api/me/applications — the signed-in candidate's applications (no HR notes). */
export async function GET() {
  const scope = await selfScope();
  if (isResponse(scope)) return scope;
  const { data, error } = await scope.client.from("my_applications").select("*").order("applied_at", { ascending: false });
  if (error) return postgresErrorResponse(error, "me:applications:list");
  return Response.json({ rows: data ?? [] });
}

/**
 * POST /api/me/applications { job_id, resume_id } — apply to a published job.
 * submit_application() checks the job is open, the resume belongs to the
 * caller and that they have not applied already (HR409).
 */
export async function POST(request: Request) {
  const scope = await selfScope();
  if (isResponse(scope)) return scope;
  const json = await readJson(request);
  if (isResponse(json)) return json;
  const parsed = applySchema.safeParse(json);
  if (!parsed.success) return jsonError(422, "Choose a job and a resume.", fieldErrorsOf(parsed.error));

  const { data, error } = await scope.client.rpc("submit_application", { p_job_id: parsed.data.job_id, p_resume_id: parsed.data.resume_id });
  if (error) return postgresErrorResponse(error, "me:applications:submit");
  queueEmailDispatch(); // confirmation e-mail queued in the same transaction
  return Response.json({ application_id: data as string }, { status: 201 });
}
