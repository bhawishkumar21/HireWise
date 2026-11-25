import * as h from "@/lib/candidates/api-handlers";

type Ctx = RouteContext<"/api/me/sections/[section]/[itemId]">;

export async function PATCH(request: Request, ctx: Ctx) {
  const { section, itemId } = await ctx.params;
  return h.updateItem(h.selfScope(), section, itemId, request);
}

export async function DELETE(_request: Request, ctx: Ctx) {
  const { section, itemId } = await ctx.params;
  return h.deleteItem(h.selfScope(), section, itemId);
}
