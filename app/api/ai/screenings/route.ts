import { isResponse, requireHrApi } from "@/lib/hr-auth";
import type { NextRequest } from "next/server";
import { z } from "zod";
import { jsonError, mutationErrorResponse } from "@/lib/api";
import { listScreenings, parseScreeningListParams } from "@/lib/ai/queries";
import { runScreening } from "@/lib/ai/resume-screening";

export const maxDuration = 300;

/** GET /api/ai/screenings?q=&job=&status=&from=&to=&page= — screening history. */
export async function GET(request: NextRequest) {
  const actor = await requireHrApi();
  if (isResponse(actor)) return actor;
  const params = parseScreeningListParams(Object.fromEntries(request.nextUrl.searchParams));
  try {
    return Response.json(await listScreenings(params));
  } catch (err) {
    console.error("[ai:screenings:list]", err);
    return jsonError(500, "Could not load screenings.");
  }
}

const bodySchema = z.object({ candidate_id: z.uuid(), job_id: z.uuid() });

/**
 * POST /api/ai/screenings { candidate_id, job_id } — runs a NEW screening
 * (previous results are never overwritten). Advisory only: it never changes
 * application status.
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
  const parsed = bodySchema.safeParse(json);
  if (!parsed.success) return jsonError(422, "candidate_id and job_id must be valid ids.");
  const r = await runScreening(parsed.data.candidate_id, parsed.data.job_id, null, actor.id);
  return r.ok ? Response.json(r.data, { status: 201 }) : mutationErrorResponse(r, "ai:screen");
}
