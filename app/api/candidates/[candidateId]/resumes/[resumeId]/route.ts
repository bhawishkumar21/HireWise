import * as h from "@/lib/candidates/api-handlers";

type Ctx = RouteContext<"/api/candidates/[candidateId]/resumes/[resumeId]">;

/** POST multipart { file } — replace this version. */
export async function POST(request: Request, ctx: Ctx) {
  const { candidateId, resumeId } = await ctx.params;
  return h.replaceResume(h.hrScope(candidateId), resumeId, request);
}

/** PATCH { primary: true } */
export async function PATCH(request: Request, ctx: Ctx) {
  const { candidateId, resumeId } = await ctx.params;
  return h.makePrimary(h.hrScope(candidateId), resumeId, request);
}

export async function DELETE(_request: Request, ctx: Ctx) {
  const { candidateId, resumeId } = await ctx.params;
  return h.deleteResume(h.hrScope(candidateId), resumeId);
}
