import { isResponse, requireHrApi } from "@/lib/hr-auth";
import { jsonError } from "@/lib/api";
import { getParsingDetail } from "@/lib/ai/queries";

/** GET /api/ai/parsing/:parsingId — status, extracted data and review outcome. */
export async function GET(_request: Request, ctx: RouteContext<"/api/ai/parsing/[parsingId]">) {
  const actor = await requireHrApi();
  if (isResponse(actor)) return actor;
  const { parsingId } = await ctx.params;
  try {
    const parsing = await getParsingDetail(parsingId);
    return parsing ? Response.json({ parsing }) : jsonError(404, "Parsing result not found.");
  } catch (err) {
    console.error("[ai:parsing:get]", err);
    return jsonError(500, "Could not load the parsing result.");
  }
}
