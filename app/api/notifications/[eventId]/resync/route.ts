import { jsonError } from "@/lib/api";
import { isResponse, requireHrApi } from "@/lib/hr-auth";
import { isUuid } from "@/lib/list-params";
import { resyncRecords } from "@/lib/notifications/service";

/**
 * POST /api/notifications/:eventId/resync   (HR only)
 * Re-runs the Google Sheets part of an event through the n8n workflow
 * (no e-mail is sent) and records the outcome.
 */
export async function POST(_request: Request, ctx: RouteContext<"/api/notifications/[eventId]/resync">) {
  const actor = await requireHrApi();
  if (isResponse(actor)) return actor;
  const { eventId } = await ctx.params;
  if (!isUuid(eventId)) return jsonError(404, "Notification not found.");
  try {
    const r = await resyncRecords(eventId, actor.id);
    if (!r.ok) return jsonError(r.status, r.error);
    return Response.json({ event_id: eventId, sheets_status: r.status, error: r.error ?? null });
  } catch (err) {
    console.error("[notifications:resync]", err);
    return jsonError(500, "Could not resync the records. Please try again.");
  }
}
