import {
  isAuthPKCECodeVerifierMissingError,
  type EmailOtpType,
  type SupabaseClient,
} from "@supabase/supabase-js";
import { NextResponse, type NextRequest } from "next/server";
import {
  audienceForNext,
  destinationFor,
  safeNext,
  statusForAuthError,
  type AuthFlow,
  type ConfirmStatus,
} from "@/lib/auth-redirect";
import { createUserClient } from "@/lib/supabase/user";

const EMAIL_OTP_TYPES: readonly string[] = [
  "signup",
  "invite",
  "magiclink",
  "recovery",
  "email_change",
  "email",
];

/**
 * GET /auth/callback — where Supabase sends the browser back after an e-mail
 * link (sign-up confirmation, resend) or Google sign-in.
 *
 * Supabase can come back in several shapes; each is handled:
 *   ?code=…                     PKCE (sign-up from this app, Google). The code
 *                               is exchanged with the verifier cookie that was
 *                               set when the flow started — in THIS browser.
 *   ?token_hash=…&type=…        e-mail template using {{ .TokenHash }} —
 *                               verified here, works in any browser.
 *   ?error=…&error_code=…       expired / used / cancelled.
 *   #access_token=… / #error=…  implicit links (e.g. sent from the Supabase
 *                               dashboard). A fragment never reaches the
 *                               server, so /auth/confirm reads it in the
 *                               browser (the fragment survives the redirect).
 *
 * Supabase confirms the address BEFORE redirecting with a code, so a failed
 * exchange because this browser lacks the verifier (link opened in another
 * browser or the mail app) is reported as "confirmed — please sign in", not
 * as an invalid link. No session is created in that case.
 */
export async function GET(request: NextRequest) {
  const url = request.nextUrl;
  const p = url.searchParams;
  const next = safeNext(p.get("next"));
  const flow: AuthFlow = p.get("flow") === "oauth" ? "oauth" : "email";
  const go = (path: string) => NextResponse.redirect(new URL(path, url.origin));
  const outcome = (status: ConfirmStatus) =>
    go(`/auth/confirm?${new URLSearchParams({ status, flow, next })}`);

  const errorCode = p.get("error_code") ?? p.get("error");
  if (errorCode) return outcome(statusForAuthError(errorCode, flow));

  const tokenHash = p.get("token_hash");
  const type = p.get("type");
  const code = p.get("code");

  if (tokenHash && type && EMAIL_OTP_TYPES.includes(type)) {
    const supabase = await createUserClient();
    const { data, error } = await supabase.auth.verifyOtp({
      type: type as EmailOtpType,
      token_hash: tokenHash,
    });
    if (!error && data.user)
      return go(await landingFor(supabase, data.user.id, next));
    return outcome(statusForAuthError(error?.code, flow));
  }

  if (code) {
    const supabase = await createUserClient();
    const { data, error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error && data.user)
      return go(await landingFor(supabase, data.user.id, next));
    if (isAuthPKCECodeVerifierMissingError(error))
      return outcome(flow === "oauth" ? "oauth_failed" : "confirmed");
    console.warn(
      "[auth:callback] code exchange failed:",
      error?.code ?? error?.name,
    );
    return outcome(statusForAuthError(error?.code, flow));
  }

  // No query parameters: the result is in the URL fragment (or the link was
  // truncated). /auth/confirm decides in the browser.
  return go(`/auth/confirm?${new URLSearchParams({ flow, next })}`);
}

/** Role-aware landing page for the user who just signed in. */
async function landingFor(
  supabase: SupabaseClient,
  userId: string,
  next: string,
): Promise<string> {
  // RLS: a user can read only their own profile.
  const { data: profile } = await supabase
    .from("profiles")
    .select("role")
    .eq("id", userId)
    .maybeSingle();
  return destinationFor(
    (profile?.role as string | undefined) ?? "candidate",
    audienceForNext(next),
    next,
  );
}
