import * as h from "@/lib/candidates/api-handlers";

type Ctx = RouteContext<"/api/me/resumes/[resumeId]">;

export async function POST(request: Request, ctx: Ctx) {
  const { resumeId } = await ctx.params;
  return h.replaceResume(h.selfScope(), resumeId, request);
}

export async function PATCH(request: Request, ctx: Ctx) {
  const { resumeId } = await ctx.params;
  return h.makePrimary(h.selfScope(), resumeId, request);
}

export async function DELETE(_request: Request, ctx: Ctx) {
  const { resumeId } = await ctx.params;
  return h.deleteResume(h.selfScope(), resumeId);
}
