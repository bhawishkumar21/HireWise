import { z } from "zod";
import { jsonError } from "@/lib/api";
import { recordAudit } from "@/lib/audit";
import { isResponse, requireHrApi } from "@/lib/hr-auth";
import { isUuid } from "@/lib/list-params";
import { readJson, sameOriginOr403 } from "@/lib/request-guard";
import { getUser, setUserRole } from "@/lib/users";

const schema = z.object({ role: z.enum(["hr", "candidate"], { error: "Choose HR or Candidate" }) }).strict();

/**
 * POST /api/users/:userId/role { role: "hr" | "candidate" } — HR grants or removes HR access
 * for ANOTHER account. Never for yourself, never for interviewer logins, and
 * never removing the last active HR account. Role is not editable anywhere else
 * (the database only lets signed-in users update their own full_name).
 */
export async function POST(request: Request, ctx: RouteContext<"/api/users/[userId]/role">) {
  const refused = sameOriginOr403(request);
  if (refused) return refused;
  const actor = await requireHrApi();
  if (isResponse(actor)) return actor;
  const { userId } = await ctx.params;
  if (!isUuid(userId)) return jsonError(404, "Account not found.");
  const json = await readJson(request);
  if (isResponse(json)) return json;
  const parsed = schema.safeParse(json);
  if (!parsed.success) return jsonError(422, "Choose HR or Candidate.");
  const target = await getUser(userId);
  if (!target) return jsonError(404, "Account not found.");
  const r = await setUserRole(actor.id, target, parsed.data.role);
  if (!r.ok) return jsonError(r.status, r.error);
  await recordAudit(actor, { category: "users", action: parsed.data.role === "hr" ? "hr_access_granted" : "hr_access_removed", entityType: "user", entityId: userId, metadata: { email: target.email, from: r.before, to: r.after } });
  return Response.json({ ok: true, role: parsed.data.role });
}
