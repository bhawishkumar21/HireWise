import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

/**
 * 1. Keeps the Supabase session cookie fresh.
 * 2. Gates the HR workspace: /hr pages need a signed-in user whose profile
 *    role is hr/admin; everyone else goes to /hr-sign-in.
 * Route handlers and data loaders verify access themselves as well
 * (lib/hr-auth.ts), and the database enforces RLS.
 */
export async function proxy(request: NextRequest) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !anonKey) return NextResponse.next({ request });

  let response = NextResponse.next({ request });
  const supabase = createServerClient(url, anonKey, {
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll: (toSet) => {
        for (const { name, value } of toSet) request.cookies.set(name, value);
        response = NextResponse.next({ request });
        for (const { name, value, options } of toSet) response.cookies.set(name, value, options);
      },
    },
  });

  const { data } = await supabase.auth.getUser();
  let user = data.user;
  // Deactivated in HR → User Management (Supabase Auth ban). The ban stops new
  // sign-ins and token refresh; this also ends a session that is still open,
  // so pages and APIs below see a signed-out request.
  const bannedUntil = (user as { banned_until?: string | null } | null)?.banned_until;
  if (user && bannedUntil && new Date(bannedUntil).getTime() > Date.now()) {
    await supabase.auth.signOut({ scope: "local" });
    user = null;
  }
  const path = request.nextUrl.pathname;

  if (path === "/hr" || path.startsWith("/hr/")) {
    const deny = (error?: string) => {
      const to = new URL("/hr-sign-in", request.url);
      to.searchParams.set("next", path);
      if (error) to.searchParams.set("error", error);
      const redirect = NextResponse.redirect(to);
      for (const c of response.cookies.getAll()) redirect.cookies.set(c);
      return redirect;
    };
    if (!user) return deny();
    const { data: profile } = await supabase.from("profiles").select("role").eq("id", user.id).maybeSingle();
    if (profile?.role !== "hr" && profile?.role !== "admin") return deny("forbidden");
  }

  // Interviewer workspace: signed-in users only. Whether the account is an
  // (active) interviewer is decided per request by claim_interviewer_account().
  if (path === "/interviewer" || path.startsWith("/interviewer/")) {
    if (!user) {
      const to = new URL("/interviewer-sign-in", request.url);
      to.searchParams.set("next", path);
      const redirect = NextResponse.redirect(to);
      for (const c of response.cookies.getAll()) redirect.cookies.set(c);
      return redirect;
    }
  }

  return response;
}

export const config = {
  matcher: ["/hr", "/hr/:path*", "/interviewer", "/interviewer/:path*", "/portal/:path*", "/api/:path*", "/auth/:path*", "/hr-sign-in", "/interviewer-sign-in"],
};
