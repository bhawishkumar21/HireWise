import { z } from "zod";
import { jsonError } from "@/lib/api";
import { createUserClient } from "@/lib/supabase/user";

const bodySchema = z.object({
  access_token: z.string().min(20).max(8192),
  refresh_token: z.string().min(1).max(1024),
});

/**
 * POST /api/auth/session { access_token, refresh_token }
 *
 * Completes an "implicit" Supabase e-mail link (tokens in the URL fragment,
 * read by /auth/confirm in the browser) by storing the session in the usual
 * HttpOnly-capable cookie. Supabase validates the tokens (setSession checks
 * the access token with the Auth server), so nothing is trusted from the
 * client. Same-origin only, to prevent login CSRF.
 */
export async function POST(request: Request) {
  const origin = request.headers.get("origin");
  if (!origin || origin !== new URL(request.url).origin)
    return jsonError(403, "Cross-site request refused.");

  let json: unknown;
  try {
    json = await request.json();
  } catch {
    return jsonError(400, "Expected a JSON body.");
  }
  const parsed = bodySchema.safeParse(json);
  if (!parsed.success) return jsonError(422, "Invalid sign-in link.");

  const supabase = await createUserClient();
  const { data, error } = await supabase.auth.setSession(parsed.data);
  if (error || !data.user)
    return jsonError(401, "This sign-in link is invalid or has expired.");
  if (!data.user.email_confirmed_at) {
    await supabase.auth.signOut({ scope: "local" });
    return jsonError(403, "Please confirm your email address first.");
  }
  const { data: profile } = await supabase
    .from("profiles")
    .select("role")
    .eq("id", data.user.id)
    .maybeSingle();
  return Response.json({
    ok: true,
    role: (profile?.role as string | undefined) ?? "candidate",
  });
}
