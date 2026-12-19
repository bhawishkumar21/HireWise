import { jsonError } from "@/lib/api";
import { readJson } from "@/lib/applications/api";
import { recordAudit } from "@/lib/audit";
import { isResponse, requireHrApi } from "@/lib/hr-auth";
import { inviteInterviewer } from "@/lib/interviews/accounts";
import { createInterviewer, interviewErrorResponse } from "@/lib/interviews/mutations";
import { interviewerSchema } from "@/lib/interviews/validation";
import { sameOriginOr403 } from "@/lib/request-guard";
import { fieldErrorsOf } from "@/lib/validation";

/**
 * POST { full_name, email, designation?, department_id?, is_active?, send_invite? }
 * Adds an interviewer (HR only). With send_invite, also e-mails the
 * invitation; a failed invitation never undoes the new record (HR can retry).
 */
export async function POST(request: Request) {
  const refused = sameOriginOr403(request);
  if (refused) return refused;
  const actor = await requireHrApi();
  if (isResponse(actor)) return actor;
  const json = await readJson(request);
  if (isResponse(json)) return json;
  const parsed = interviewerSchema.safeParse(json);
  if (!parsed.success) return jsonError(422, "Please fix the highlighted fields.", fieldErrorsOf(parsed.error));
  const r = await createInterviewer(parsed.data, actor);
  if (!r.ok) return interviewErrorResponse(r, "interviewers:create");
  await recordAudit(actor, { category: "users", action: "interviewer_created", entityType: "interviewer", entityId: r.data.interviewer_id, metadata: { name: parsed.data.full_name } });

  if (!parsed.data.send_invite || !parsed.data.is_active) return Response.json({ ...r.data, invite: null }, { status: 201 });
  const invite = await inviteInterviewer(r.data.interviewer_id, actor, new URL(request.url).origin);
  if (invite.ok) {
    await recordAudit(actor, { category: "users", action: invite.outcome === "linked_existing" ? "interviewer_linked" : "interviewer_invited", entityType: "interviewer", entityId: r.data.interviewer_id, metadata: { outcome: invite.outcome } });
  }
  return Response.json({ ...r.data, invite }, { status: 201 });
}
