import * as h from "@/lib/candidates/api-handlers";

type Ctx = RouteContext<"/api/me/resumes/[resumeId]/file">;

export async function GET(request: Request, ctx: Ctx) {
  const { resumeId } = await ctx.params;
  return h.resumeFile(h.selfScope(), resumeId, request);
}
