import { jsonError, postgresErrorResponse } from "@/lib/api";
import { isResponse, requireHrApi } from "@/lib/hr-auth";
import { isUuid } from "@/lib/list-params";
import { queueEmailDispatch } from "@/lib/notifications/service";
import { getSupabaseAdmin } from "@/lib/supabase/admin";

/**
 * POST /api/notifications/:eventId/retry   (HR only)
 * Re-queues a failed or skipped e-mail (three more attempts) and dispatches it.
 */
export async function POST(_request: Request, ctx: RouteContext<"/api/notifications/[eventId]/retry">) {
  const actor = await requireHrApi();
  if (isResponse(actor)) return actor;
  const { eventId } = await ctx.params;
  if (!isUuid(eventId)) return jsonError(404, "Notification not found.");
  const { data, error } = await getSupabaseAdmin().rpc("email_retry", { p_event_id: eventId, p_actor: actor.id });
  if (error) return postgresErrorResponse(error, "notifications:retry");
  queueEmailDispatch();
  return Response.json({ event_id: eventId, status: data as string });
}
