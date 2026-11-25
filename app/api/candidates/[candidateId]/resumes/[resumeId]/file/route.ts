import * as h from "@/lib/candidates/api-handlers";

type Ctx = RouteContext<"/api/candidates/[candidateId]/resumes/[resumeId]/file">;

/** GET [?download=1] — redirects to a 60-second signed URL. */
export async function GET(request: Request, ctx: Ctx) {
  const { candidateId, resumeId } = await ctx.params;
  return h.resumeFile(h.hrScope(candidateId), resumeId, request);
}
