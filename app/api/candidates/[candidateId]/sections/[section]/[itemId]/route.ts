import * as h from "@/lib/candidates/api-handlers";

type Ctx = RouteContext<"/api/candidates/[candidateId]/sections/[section]/[itemId]">;

export async function PATCH(request: Request, ctx: Ctx) {
  const { candidateId, section, itemId } = await ctx.params;
  return h.updateItem(h.hrScope(candidateId), section, itemId, request);
}

export async function DELETE(_request: Request, ctx: Ctx) {
  const { candidateId, section, itemId } = await ctx.params;
  return h.deleteItem(h.hrScope(candidateId), section, itemId);
}
