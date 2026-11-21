import "server-only";
import type { PostgrestError } from "@supabase/supabase-js";
import type { ApiError } from "@/lib/types";

export function jsonError(status: number, error: string, fieldErrors?: ApiError["fieldErrors"]) {
  const body: ApiError = fieldErrors ? { error, fieldErrors } : { error };
  return Response.json(body, { status });
}

/**
 * Maps Postgres errors to HTTP. The stored procedures in schema.sql raise
 * custom SQLSTATEs HR404 / HR409 / HR422 whose messages are safe to show.
 */
export function postgresErrorResponse(err: PostgrestError, context: string) {
  switch (err.code) {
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
    case "23514":
      return jsonError(422, "One of the values is not allowed.");
    default:
      console.error(`[${context}]`, err);
      return jsonError(500, "Unexpected database error. Please try again.");
  }
}
