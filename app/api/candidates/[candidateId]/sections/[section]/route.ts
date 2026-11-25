import * as h from "@/lib/candidates/api-handlers";

type Ctx = RouteContext<"/api/candidates/[candidateId]/sections/[section]">;

/** POST — add an education / experience / project / certification / skill. */
export async function POST(request: Request, ctx: Ctx) {
  const { candidateId, section } = await ctx.params;
  return h.createItem(h.hrScope(candidateId), section, request);
}
