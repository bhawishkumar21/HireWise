import type { NextRequest } from "next/server";
import { jsonError, postgresErrorResponse } from "@/lib/api";
import { getSupabaseAdmin } from "@/lib/supabase/admin";
import { duplicateCheckSchema } from "@/lib/validation";

/**
 * GET /api/apply/check?job_id=…&email=…
 * Lets the application form warn about a duplicate before the upload starts.
 * The authoritative check still happens in POST /api/apply and the DB constraint.
 */
export async function GET(request: NextRequest) {
  const parsed = duplicateCheckSchema.safeParse({
    job_id: request.nextUrl.searchParams.get("job_id"),
    email: request.nextUrl.searchParams.get("email"),
  });
  if (!parsed.success) return jsonError(422, "job_id and a valid email are required.");

  const { data, error } = await getSupabaseAdmin()
    .from("applications")
    .select("application_id, candidates!inner ( email )")
    .eq("job_id", parsed.data.job_id)
    .eq("candidates.email", parsed.data.email)
    .limit(1);
  if (error) return postgresErrorResponse(error, "apply:check");

  return Response.json({ duplicate: (data ?? []).length > 0 });
}
