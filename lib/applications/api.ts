import "server-only";
import { jsonError } from "@/lib/api";

/** Reads a JSON body, or returns a 400 response. */
export async function readJson(request: Request): Promise<unknown | Response> {
  try {
    return await request.json();
  } catch {
    return jsonError(400, "Expected a JSON body.");
  }
}

export const isResponse = (x: unknown): x is Response => x instanceof Response;
