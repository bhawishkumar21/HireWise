import { isResponse, requireHrApi } from "@/lib/hr-auth";
import { z } from "zod";
import { jsonError, postgresErrorResponse } from "@/lib/api";
import { APPLY_SECTIONS, buildApplyRows } from "@/lib/ai/apply-parsed";
import { getParsingDetail } from "@/lib/ai/queries";
import { parsedResumeSchema, sanitizeParsedResume } from "@/lib/ai/schemas";
import { getSupabaseAdmin } from "@/lib/supabase/admin";

const bodySchema = z.discriminatedUnion("decision", [
  z.object({ decision: z.literal("reject") }),
  z.object({
    decision: z.literal("approve"),
    data: parsedResumeSchema,
    sections: z.array(z.enum(APPLY_SECTIONS)).min(1, { error: "Choose at least one section to apply" }),
  }),
]);

/**
 * POST /api/ai/parsing/:parsingId/review
 *   { decision: "reject" }
 *   { decision: "approve", data: <HR-edited extraction>, sections: [...] }
 * Approval applies ONLY the chosen sections, atomically, skipping duplicates.
 */
export async function POST(request: Request, ctx: RouteContext<"/api/ai/parsing/[parsingId]/review">) {
  const actor = await requireHrApi();
  if (isResponse(actor)) return actor;
  const { parsingId } = await ctx.params;
  let json: unknown;
  try {
    json = await request.json();
  } catch {
    return jsonError(400, "Expected a JSON body.");
  }
  const parsed = bodySchema.safeParse(json);
  if (!parsed.success) return jsonError(422, parsed.error.issues[0]?.message ?? "Invalid review.");

  const detail = await getParsingDetail(parsingId).catch(() => null);
  if (!detail) return jsonError(404, "Parsing result not found.");
  if (detail.status !== "review_required") return jsonError(409, "This extraction has already been reviewed.");
  const db = getSupabaseAdmin();

  if (parsed.data.decision === "reject") {
    const { error } = await db.rpc("reject_parsed_profile", { p_parsing_id: parsingId });
    return error ? postgresErrorResponse(error, "ai:review:reject") : Response.json({ status: "rejected" });
  }

  const { data: cand } = await db.from("candidates").select("full_name").eq("candidate_id", detail.candidate_id).single();
  const approved = sanitizeParsedResume(parsed.data.data);
  const { rows, skipped } = buildApplyRows(approved, parsed.data.sections, cand?.full_name ?? "");
  const { data, error } = await db.rpc("apply_parsed_profile", {
    p_parsing_id: parsingId,
    p_approved_data: approved,
    p_rows: rows,
    p_sections: parsed.data.sections,
  });
  if (error) return postgresErrorResponse(error, "ai:review:apply");
  return Response.json({ status: "approved", applied: data, skipped });
}
