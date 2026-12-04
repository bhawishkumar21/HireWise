import "server-only";
import { jsonError } from "@/lib/api";

/** Refuses cross-site requests to privileged endpoints (defence in depth on top of SameSite cookies). */
export function sameOriginOr403(request: Request): Response | null {
  const origin = request.headers.get("origin");
  if (origin && origin !== new URL(request.url).origin) return jsonError(403, "Request refused.");
  return null;
}

export async function readJson(request: Request): Promise<unknown | Response> {
  try {
    return await request.json();
  } catch {
    return jsonError(400, "Expected a JSON body.");
  }
}
