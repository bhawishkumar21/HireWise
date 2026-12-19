/*
 * Shared by the auth forms (client) and the auth callback (server): where a
 * signed-in user goes next, and how sign-in links come back to /auth/callback.
 * Access is still enforced on the server (proxy.ts, lib/hr-auth.ts, RLS);
 * this only avoids a pointless "forbidden" bounce.
 */

export type Audience = "candidate" | "hr" | "interviewer";

const AREA: Record<string, { prefix: string; home: string }> = {
  admin: { prefix: "/hr", home: "/hr/dashboard" },
  hr: { prefix: "/hr", home: "/hr/dashboard" },
  interviewer: { prefix: "/interviewer", home: "/interviewer/interviews" },
  candidate: { prefix: "/portal", home: "/portal/dashboard" },
};

/**
 * Each role lands in its own area, keeping `next` only when it points inside
 * that area. A not-yet-linked interviewer still has the candidate role
 * (linking happens on the first interviewer page load), so the interviewer
 * sign-in keeps its `next` for them.
 */
export function destinationFor(
  role: string,
  audience: Audience,
  next: string,
): string {
  // Interviewer sign-in: HR/admin accounts can also sit on an interview panel,
  // so they go where they asked to. The interviewer pages decide access.
  if (audience === "interviewer" && (role === "candidate" || role === "hr" || role === "admin") && audienceForNext(next) === "interviewer") return next;
  const area = AREA[role] ?? AREA.candidate;
  return next === area.prefix || next.startsWith(`${area.prefix}/`)
    ? next
    : area.home;
}

/**
 * The audience implied by where a link is headed. An e-mail or Google link
 * bound for the interviewer workspace (e.g. an invitation) keeps its target
 * even before the account is linked as an interviewer.
 */
export function audienceForNext(next: string): Audience {
  return next === "/interviewer" || next.startsWith("/interviewer/") || next.startsWith("/interviewer?") ? "interviewer" : "candidate";
}

/** Only same-site relative paths are accepted as a return target. */
export function safeNext(
  raw: string | null | undefined,
  fallback = "/portal/dashboard",
): string {
  return typeof raw === "string" &&
    raw.startsWith("/") &&
    !raw.startsWith("//") &&
    !raw.startsWith("/\\")
    ? raw
    : fallback;
}

/** How a sign-in link started: an e-mail link (confirmation / resend) or Google OAuth. */
export type AuthFlow = "email" | "oauth";

/** The /auth/callback URL that Supabase redirects back to. */
export function callbackUrl(
  origin: string,
  flow: AuthFlow,
  next: string,
): string {
  const u = new URL("/auth/callback", origin);
  if (flow === "oauth") u.searchParams.set("flow", "oauth");
  u.searchParams.set("next", safeNext(next));
  return u.toString();
}

/**
 * Outcome shown on /auth/confirm when a link could not sign the user in.
 * - confirmed:     the address is confirmed, but this browser has no session (sign in)
 * - expired:       the link expired or was already used
 * - invalid:       the link is malformed or not recognised
 * - cancelled:     the user cancelled Google sign-in
 * - oauth_failed:  Google sign-in could not be completed
 */
export type ConfirmStatus =
  "confirmed" | "expired" | "invalid" | "cancelled" | "oauth_failed";
export const CONFIRM_STATUSES: readonly ConfirmStatus[] = [
  "confirmed",
  "expired",
  "invalid",
  "cancelled",
  "oauth_failed",
];

/** Maps a Supabase redirect error (`error` / `error_code`) to what the user is told. */
export function statusForAuthError(
  code: string | null | undefined,
  flow: AuthFlow,
): ConfirmStatus {
  const c = (code ?? "").toLowerCase();
  if (
    c === "otp_expired" ||
    c === "flow_state_expired" ||
    c === "flow_state_not_found"
  )
    return flow === "oauth" ? "oauth_failed" : "expired";
  if (flow === "oauth")
    return c === "access_denied" ? "cancelled" : "oauth_failed";
  return c === "access_denied" ? "expired" : "invalid";
}
