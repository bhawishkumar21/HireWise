import { jsonError } from "@/lib/api";
import { signInSchema } from "@/lib/candidates/validation";
import { createUserClient } from "@/lib/supabase/user";
import { fieldErrorsOf } from "@/lib/validation";

/**
 * POST /api/auth/sign-in { email, password } — sets the session cookie and
 * returns the account role so the form can send each role to its own area.
 * The role is only a routing hint: every HR page and API re-checks it on the
 * server (proxy.ts, lib/hr-auth.ts) and the database enforces RLS.
 */
export async function POST(request: Request) {
  let json: unknown;
  try {
    json = await request.json();
  } catch {
    return jsonError(400, "Expected a JSON body.");
  }
  const parsed = signInSchema.safeParse(json);
  if (!parsed.success) return jsonError(422, "Please fix the highlighted fields.", fieldErrorsOf(parsed.error));

  const supabase = await createUserClient();
  const { data, error } = await supabase.auth.signInWithPassword(parsed.data);
  if (error) {
    if (error.code === "email_not_confirmed") {
      return jsonError(403, "Please confirm your email address first — check your inbox for the link.");
    }
    if (error.status === 429) return jsonError(429, "Too many attempts. Please wait a moment and try again.");
    // Deactivated from HR → User Management (Supabase Auth ban). 423, not 403: 403 means "unconfirmed" to the form.
    if (error.code === "user_banned") return jsonError(423, "This account has been deactivated. Please contact the HR team.");
    // Same message for unknown email and wrong password (no account enumeration).
    return jsonError(401, "Incorrect email or password.");
  }
  // RLS: a user can read only their own profile.
  const { data: profile } = await supabase.from("profiles").select("role").eq("id", data.user.id).maybeSingle();
  return Response.json({ ok: true, role: (profile?.role as string | undefined) ?? "candidate" });
}
