import { isResponse, requireHrApi } from "@/lib/hr-auth";
import { jsonError } from "@/lib/api";
import { getScreening } from "@/lib/ai/queries";

/** GET /api/ai/screenings/:screeningId — one result plus its history for the same candidate × job. */
export async function GET(_request: Request, ctx: RouteContext<"/api/ai/screenings/[screeningId]">) {
  const actor = await requireHrApi();
  if (isResponse(actor)) return actor;
  const { screeningId } = await ctx.params;
  try {
    const result = await getScreening(screeningId);
    return result ? Response.json(result) : jsonError(404, "Screening not found.");
  } catch (err) {
    console.error("[ai:screenings:get]", err);
    return jsonError(500, "Could not load the screening.");
  }
}
