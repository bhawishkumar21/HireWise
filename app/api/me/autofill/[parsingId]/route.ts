import { jsonError } from "@/lib/api";
import { applyAutofill, applyBodySchema } from "@/lib/ai/autofill";
import { getCandidateSession } from "@/lib/auth";
import { isUuid } from "@/lib/list-params";
import { readJson, sameOriginOr403 } from "@/lib/request-guard";

/**
 * POST /api/me/autofill/:parsingId { data, personal_fields, summary_fields, sections }
 * Saves the details the candidate reviewed and ticked. Re-validated and
 * sanitised on the server; existing list entries are never duplicated and
 * personal/summary fields change only when the candidate chose them.
 */
export async function POST(request: Request, ctx: RouteContext<"/api/me/autofill/[parsingId]">) {
  const refused = sameOriginOr403(request);
  if (refused) return refused;
  const res = await getCandidateSession();
  if (!res.ok) return res.reason === "signed_out" ? jsonError(401, "Please sign in to continue.") : jsonError(409, res.message);
  const { parsingId } = await ctx.params;
  if (!isUuid(parsingId)) return jsonError(404, "This resume reading was not found.");
  const json = await readJson(request);
  if (json instanceof Response) return json;
  const parsed = applyBodySchema.safeParse(json);
  if (!parsed.success) return jsonError(422, "Some details are not in the expected format. Please review them and try again.");
  const r = await applyAutofill(res.session, parsingId, parsed.data);
  if (!r.ok) return jsonError(r.status, r.error);
  return Response.json({ applied: r.applied, skipped: r.skipped, already_in_profile: r.alreadyThere });
}
