import { isResponse, requireHrApi } from "@/lib/hr-auth";
import { jsonError, mutationErrorResponse } from "@/lib/api";
import * as h from "@/lib/candidates/api-handlers";
import { deleteCandidate } from "@/lib/candidates/mutations";
import { isUuid } from "@/lib/list-params";

type Ctx = RouteContext<"/api/candidates/[candidateId]">;

/** GET — full candidate profile. */
export async function GET(_request: Request, ctx: Ctx) {
  const actor = await requireHrApi();
  if (isResponse(actor)) return actor;
  const { candidateId } = await ctx.params;
  return h.getProfile(h.hrScope(candidateId));
}

/** PATCH { part: "personal" | "summary", ...fields } */
export async function PATCH(request: Request, ctx: Ctx) {
  const actor = await requireHrApi();
  if (isResponse(actor)) return actor;
  const { candidateId } = await ctx.params;
  return h.patchProfile(h.hrScope(candidateId), request);
}

/** DELETE — removes the profile and its files (blocked if they have applications). */
export async function DELETE(_request: Request, ctx: Ctx) {
  const actor = await requireHrApi();
  if (isResponse(actor)) return actor;
  const { candidateId } = await ctx.params;
  if (!isUuid(candidateId)) return jsonError(404, "Candidate not found.");
  const r = await deleteCandidate(candidateId);
  return r.ok ? Response.json(r.data) : mutationErrorResponse(r, "candidates:delete");
}
