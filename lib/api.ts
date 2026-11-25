import "server-only";
import type { PostgrestError } from "@supabase/supabase-js";
import type { MutationResult } from "@/lib/mutations/jobs";
import type { ApiError } from "@/lib/types";

export function jsonError(status: number, error: string, fieldErrors?: ApiError["fieldErrors"]) {
  const body: ApiError = fieldErrors ? { error, fieldErrors } : { error };
  return Response.json(body, { status });
}

/**
 * Maps Postgres errors to HTTP. The stored procedures and triggers raise
 * custom SQLSTATEs HR404 / HR409 / HR422 whose messages are safe to show.
 */
export function postgresErrorResponse(err: PostgrestError, context: string) {
  switch (err.code) {
    case "HR401":
      return jsonError(401, err.message);
    case "HR403":
      return jsonError(403, err.message);
    case "HR404":
      return jsonError(404, err.message);
    case "HR409":
      return jsonError(409, err.message);
    case "HR422":
      return jsonError(422, err.message);
    case "23505":
      return jsonError(409, "This record already exists.");
    case "23503":
      return jsonError(422, "A referenced record does not exist.");
    case "23001":
      return jsonError(409, "This record is still referenced by other data and cannot be removed.");
    case "23514":
      return jsonError(422, "One of the values is not allowed.");
    case "42501":
      console.error(`[${context}]`, err);
      return jsonError(500, "The database denied access. Apply migration 0002 (it adds the required grants).");
    case "PGRST205":
    case "42P01":
      console.error(`[${context}]`, err);
      return jsonError(500, "A required table is missing. Apply the migrations in supabase/migrations.");
    default:
      console.error(`[${context}]`, err);
      return jsonError(500, "Unexpected database error. Please try again.");
  }
}

/** Turns a failed MutationResult into an HTTP error response. */
export function mutationErrorResponse<T>(result: Extract<MutationResult<T>, { ok: false }>, context: string) {
  if (result.dbError) return postgresErrorResponse(result.dbError, context);
  return jsonError(result.status, result.error, result.fieldErrors);
}
