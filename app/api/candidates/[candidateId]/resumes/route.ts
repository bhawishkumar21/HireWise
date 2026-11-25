import * as h from "@/lib/candidates/api-handlers";

type Ctx = RouteContext<"/api/candidates/[candidateId]/resumes">;

/** POST multipart { file, primary? } — upload a new resume version. */
export async function POST(request: Request, ctx: Ctx) {
  const { candidateId } = await ctx.params;
  return h.uploadResume(h.hrScope(candidateId), request);
}
