import { jsonError } from "@/lib/api";
import { signInSchema } from "@/lib/candidates/validation";
import { createUserClient } from "@/lib/supabase/user";
import { fieldErrorsOf } from "@/lib/validation";

/** POST /api/auth/sign-in { email, password } — sets the session cookie. */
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
  const { error } = await supabase.auth.signInWithPassword(parsed.data);
  if (error) {
    if (error.code === "email_not_confirmed") {
      return jsonError(403, "Please confirm your email address first — check your inbox for the link.");
    }
    if (error.status === 429) return jsonError(429, "Too many attempts. Please wait a moment and try again.");
    // Same message for unknown email and wrong password (no account enumeration).
    return jsonError(401, "Incorrect email or password.");
  }
  return Response.json({ ok: true });
}
