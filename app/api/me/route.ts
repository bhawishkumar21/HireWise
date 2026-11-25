import * as h from "@/lib/candidates/api-handlers";

/** The signed-in candidate's own profile. */
export async function GET() {
  return h.getProfile(h.selfScope());
}

/** PATCH { part: "personal" | "summary", ...fields } */
export async function PATCH(request: Request) {
  return h.patchProfile(h.selfScope(), request);
}
