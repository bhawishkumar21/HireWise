import * as h from "@/lib/candidates/api-handlers";

type Ctx = RouteContext<"/api/candidates/[candidateId]/avatar">;

export async function POST(request: Request, ctx: Ctx) {
  const { candidateId } = await ctx.params;
  return h.uploadAvatar(h.hrScope(candidateId), request);
}

export async function DELETE(_request: Request, ctx: Ctx) {
  const { candidateId } = await ctx.params;
  return h.removeAvatar(h.hrScope(candidateId));
}
