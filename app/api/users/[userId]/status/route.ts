import { z } from "zod";
import { jsonError } from "@/lib/api";
import { recordAudit } from "@/lib/audit";
import { isResponse, requireHrApi } from "@/lib/hr-auth";
import { isUuid } from "@/lib/list-params";
import { readJson, sameOriginOr403 } from "@/lib/request-guard";
import { getUser, setUserActive } from "@/lib/users";

const schema = z.object({ active: z.boolean() }).strict();

/** POST /api/users/:userId/status { active } — deactivate (block sign-in) or reactivate an account. */
export async function POST(request: Request, ctx: RouteContext<"/api/users/[userId]/status">) {
  const refused = sameOriginOr403(request);
  if (refused) return refused;
  const actor = await requireHrApi();
  if (isResponse(actor)) return actor;
  const { userId } = await ctx.params;
  if (!isUuid(userId)) return jsonError(404, "Account not found.");
  const json = await readJson(request);
  if (isResponse(json)) return json;
  const parsed = schema.safeParse(json);
  if (!parsed.success) return jsonError(422, "Expected { active: true | false }.");
  const target = await getUser(userId);
  if (!target) return jsonError(404, "Account not found.");
  const r = await setUserActive(actor.id, target, parsed.data.active);
  if (!r.ok) return jsonError(r.status, r.error);
  await recordAudit(actor, { category: "users", action: parsed.data.active ? "user_reactivated" : "user_deactivated", entityType: "user", entityId: userId, metadata: { email: target.email, role: target.role } });
  return Response.json({ ok: true, status: r.after });
}
