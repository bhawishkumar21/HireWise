import { NextResponse, type NextRequest } from "next/server";
import { createUserClient } from "@/lib/supabase/user";

/**
 * GET /auth/callback?code=…&next=/portal/dashboard
 * Target of the email-confirmation link: exchanges the one-time code for a
 * session cookie, then continues into the portal.
 */
export async function GET(request: NextRequest) {
  const url = request.nextUrl;
  const code = url.searchParams.get("code");
  const nextParam = url.searchParams.get("next") ?? "/portal/dashboard";
  // Only allow same-site relative redirects.
  const next = nextParam.startsWith("/") && !nextParam.startsWith("//") ? nextParam : "/portal/dashboard";

  if (code) {
    const supabase = await createUserClient();
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error) return NextResponse.redirect(new URL(next, url.origin));
  }
  return NextResponse.redirect(new URL("/portal/sign-in?error=link", url.origin));
}
