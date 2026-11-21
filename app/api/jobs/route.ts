import type { NextRequest } from "next/server";
import { jsonError, postgresErrorResponse } from "@/lib/api";
import { listJobs } from "@/lib/queries/jobs";
import { getSupabaseAdmin } from "@/lib/supabase/admin";
import type { CreateJobResponse } from "@/lib/types";
import { fieldErrorsOf, jobSchema } from "@/lib/validation";

/**
 * GET /api/jobs?status=open|closed|all  (default: all)
 * Returns jobs with their department and skill-weightage rules.
 */
export async function GET(request: NextRequest) {
  const raw = request.nextUrl.searchParams.get("status") ?? "all";
  if (raw !== "open" && raw !== "closed" && raw !== "all") {
    return jsonError(422, 'status must be "open", "closed" or "all".');
  }
  try {
    return Response.json({ jobs: await listJobs(raw) });
  } catch (err) {
    console.error("[jobs:get]", err);
    return jsonError(500, "Could not load jobs.");
  }
}

/**
 * POST /api/jobs  (application/json)
 * { title, department_id, description, location, employment_type,
 *   min_passing_score, skills: [{ skill_name, weightage, is_mandatory }] }
 * Job + skills are inserted atomically by the `create_job_posting` procedure.
 */
export async function POST(request: Request) {
  let json: unknown;
  try {
    json = await request.json();
  } catch {
    return jsonError(400, "Expected a JSON body.");
  }

  const parsed = jobSchema.safeParse(json);
  if (!parsed.success) {
    return jsonError(422, "Please fix the highlighted fields.", fieldErrorsOf(parsed.error));
  }
  const job = parsed.data;

  const { data, error } = await getSupabaseAdmin().rpc("create_job_posting", {
    p_title: job.title,
    p_department_id: job.department_id,
    p_description: job.description,
    p_location: job.location,
    p_employment_type: job.employment_type,
    p_min_passing_score: job.min_passing_score,
    p_skills: job.skills,
  });
  if (error) return postgresErrorResponse(error, "jobs:create");

  const body: CreateJobResponse = { job_id: data as string };
  return Response.json(body, { status: 201 });
}
