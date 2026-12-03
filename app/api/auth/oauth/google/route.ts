import { z } from "zod";
import { jsonError } from "@/lib/api";
import { callbackUrl, safeNext } from "@/lib/auth-redirect";
import { createUserClient } from "@/lib/supabase/user";

const bodySchema = z.object({ next: z.string().max(500).optional() });

/**
 * POST /api/auth/oauth/google { next? } → { url }
 *
 * Starts "Continue with Google" with the same server-side Supabase client
 * the rest of HireWise auth uses. signInWithOAuth (PKCE) stores the code
 * verifier in a cookie on this response; the browser then goes to `url`
 * (Google), and /auth/callback exchanges the returned code for a session.
 * New Google users get their profile from the on_auth_user_created trigger;
 * an existing account with the same verified email is linked by Supabase
 * (same user id → same profile, no duplicate).
 */
export async function POST(request: Request) {
  const origin = request.headers.get("origin");
  const self = new URL(request.url).origin;
  if (origin && origin !== self)
    return jsonError(403, "Cross-site request refused.");

  const json = await request.json().catch(() => ({}));
  const parsed = bodySchema.safeParse(json);
  const next = safeNext(parsed.success ? parsed.data.next : undefined);

  const supabase = await createUserClient();
  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: "google",
    options: {
      redirectTo: callbackUrl(self, "oauth", next),
      skipBrowserRedirect: true,
      queryParams: { prompt: "select_account" },
    },
  });
  if (error || !data.url) {
    console.error("[auth:google]", error?.code ?? error?.status ?? "no url");
    return jsonError(
      502,
      "Google sign-in is unavailable right now. Please try again or use your email and password.",
    );
  }
  return Response.json({ url: data.url });
}
