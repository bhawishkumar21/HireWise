import { jsonError } from "@/lib/api";
import { recordAudit } from "@/lib/audit";
import { isResponse, requireHrApi } from "@/lib/hr-auth";
import { inviteInterviewer } from "@/lib/interviews/accounts";
import { sameOriginOr403 } from "@/lib/request-guard";

/**
 * POST — send (or re-send) the interviewer's invitation e-mail, or link the
 * existing account with the same address. HR only.
 */
export async function POST(request: Request, ctx: RouteContext<"/api/interviewers/[interviewerId]/invite">) {
  const refused = sameOriginOr403(request);
  if (refused) return refused;
  const actor = await requireHrApi();
  if (isResponse(actor)) return actor;
  const { interviewerId } = await ctx.params;
  const r = await inviteInterviewer(interviewerId, actor, new URL(request.url).origin);
  if (!r.ok) return jsonError(r.status, r.error);
  await recordAudit(actor, { category: "users", action: r.outcome === "linked_existing" ? "interviewer_linked" : "interviewer_invited", entityType: "interviewer", entityId: interviewerId, metadata: { outcome: r.outcome } });
  return Response.json(r);
}
