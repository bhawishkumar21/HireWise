import * as h from "@/lib/candidates/api-handlers";

type Ctx = RouteContext<"/api/me/sections/[section]">;

export async function POST(request: Request, ctx: Ctx) {
  const { section } = await ctx.params;
  return h.createItem(h.selfScope(), section, request);
}
