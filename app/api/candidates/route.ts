import { isResponse, requireHrApi } from "@/lib/hr-auth";
import type { NextRequest } from "next/server";
import { jsonError, mutationErrorResponse } from "@/lib/api";
import { createCandidate } from "@/lib/candidates/mutations";
import { listCandidatesPage, parseCandidateListParams } from "@/lib/candidates/queries";
import { createCandidateSchema } from "@/lib/candidates/validation";
import { fieldErrorsOf } from "@/lib/validation";

/**
 * GET /api/candidates?q=&education=&experience=&skill=&resume=&status=&sort=&page=
 * HR list of candidates (same filters as the Candidates page).
 */
export async function GET(request: NextRequest) {
  const actor = await requireHrApi();
  if (isResponse(actor)) return actor;
  const params = parseCandidateListParams(Object.fromEntries(request.nextUrl.searchParams));
  try {
    return Response.json(await listCandidatesPage(params));
  } catch (err) {
    console.error("[candidates:list]", err);
    return jsonError(500, "Could not load candidates.");
  }
}

/** POST /api/candidates — HR creates a candidate profile (personal info + summary). */
export async function POST(request: Request) {
  const actor = await requireHrApi();
  if (isResponse(actor)) return actor;
  let json: unknown;
  try {
    json = await request.json();
  } catch {
    return jsonError(400, "Expected a JSON body.");
  }
  const parsed = createCandidateSchema.safeParse(json);
  if (!parsed.success) return jsonError(422, "Please fix the highlighted fields.", fieldErrorsOf(parsed.error));
  const r = await createCandidate(parsed.data);
  return r.ok ? Response.json(r.data, { status: 201 }) : mutationErrorResponse(r, "candidates:create");
}
