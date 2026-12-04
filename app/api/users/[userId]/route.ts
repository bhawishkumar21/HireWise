import { z } from "zod";
import { jsonError } from "@/lib/api";
import { recordAudit } from "@/lib/audit";
import { isResponse, requireHrApi } from "@/lib/hr-auth";
import { isUuid } from "@/lib/list-params";
import { readJson, sameOriginOr403 } from "@/lib/request-guard";
import { getUser, renameUser } from "@/lib/users";
import { fieldErrorsOf } from "@/lib/validation";

const schema = z.object({ full_name: z.string().trim().min(2, { error: "Enter a name (at least 2 characters)" }).max(120, { error: "Keep the name under 120 characters" }) }).strict();

/** PATCH /api/users/:userId { full_name } — HR edits an account's display name. */
export async function PATCH(request: Request, ctx: RouteContext<"/api/users/[userId]">) {
  const refused = sameOriginOr403(request);
  if (refused) return refused;
  const actor = await requireHrApi();
  if (isResponse(actor)) return actor;
  const { userId } = await ctx.params;
  if (!isUuid(userId)) return jsonError(404, "Account not found.");
  const json = await readJson(request);
  if (isResponse(json)) return json;
  const parsed = schema.safeParse(json);
  if (!parsed.success) return jsonError(422, "Please fix the highlighted fields.", fieldErrorsOf(parsed.error));
  const target = await getUser(userId);
  if (!target) return jsonError(404, "Account not found.");
  const r = await renameUser(actor.id, target, parsed.data.full_name);
  if (!r.ok) return jsonError(r.status, r.error);
  await recordAudit(actor, { category: "users", action: "user_renamed", entityType: "user", entityId: userId, metadata: { email: target.email, from: r.before, to: r.after } });
  return Response.json({ ok: true });
}
