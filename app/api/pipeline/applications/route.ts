import type { NextRequest } from "next/server";
import { jsonError } from "@/lib/api";
import { listPipelineBoard, listPipelineTable, parsePipelineParams } from "@/lib/applications/queries";
import { isResponse, requireHrApi } from "@/lib/hr-auth";

/** GET /api/pipeline/applications?view=board|table&q=&job=&department=&status=&assigned=&score=&from=&to=&page= */
export async function GET(request: NextRequest) {
  const actor = await requireHrApi();
  if (isResponse(actor)) return actor;
  const p = parsePipelineParams(Object.fromEntries(request.nextUrl.searchParams));
  try {
    return Response.json(p.view === "table" ? await listPipelineTable(p, actor.id) : { columns: await listPipelineBoard(p, actor.id) });
  } catch (err) {
    console.error("[pipeline:list]", err);
    return jsonError(500, "Could not load the pipeline.");
  }
}
