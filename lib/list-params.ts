/* Parsing helpers for URL-driven list state (search, filters, sort, page). */

export type SearchParamsRecord = Record<string, string | string[] | undefined>;

/** First value of a search param, trimmed; "" when absent. */
export function param(sp: SearchParamsRecord, key: string): string {
  const v = sp[key];
  return (Array.isArray(v) ? v[0] : v)?.trim() ?? "";
}

/** Returns `value` when it is one of `allowed`, else `fallback`. */
export function oneOf<T extends string>(value: string, allowed: readonly T[], fallback: T): T {
  return (allowed as readonly string[]).includes(value) ? (value as T) : fallback;
}

export function pageNumber(sp: SearchParamsRecord, key = "page"): number {
  const n = Number.parseInt(param(sp, key), 10);
  return Number.isFinite(n) && n > 0 ? Math.min(n, 10_000) : 1;
}

/**
 * Makes free text safe to embed in a PostgREST `or=(...)` filter: removes the
 * characters that carry meaning there (, ( ) * % : " ' \) and caps the length.
 */
export function sanitizeSearch(q: string): string {
  return q.replace(/[,()*%:"'\\]/g, " ").replace(/\s+/g, " ").trim().slice(0, 80);
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export function isUuid(v: string): boolean {
  return UUID_RE.test(v);
}
