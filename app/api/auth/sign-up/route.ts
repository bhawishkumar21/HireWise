import { jsonError } from "@/lib/api";
import { signUpSchema } from "@/lib/candidates/validation";
import { createUserClient } from "@/lib/supabase/user";
import { fieldErrorsOf } from "@/lib/validation";

/**
 * POST /api/auth/sign-up { full_name, email, password }
 * Creates a candidate account. When the Supabase project requires email
 * confirmation, no session is returned and the user must click the link.
 */
export async function POST(request: Request) {
  let json: unknown;
  try {
    json = await request.json();
  } catch {
    return jsonError(400, "Expected a JSON body.");
  }
  const parsed = signUpSchema.safeParse(json);
  if (!parsed.success) return jsonError(422, "Please fix the highlighted fields.", fieldErrorsOf(parsed.error));

  const origin = new URL(request.url).origin;
  const supabase = await createUserClient();
  const { data, error } = await supabase.auth.signUp({
    email: parsed.data.email,
    password: parsed.data.password,
    options: {
      data: { full_name: parsed.data.full_name },
      emailRedirectTo: `${origin}/auth/callback?next=/portal/dashboard`,
    },
  });

  if (error) {
    // Status and code only — never the email address or password.
    console.warn("[auth:sign-up]", error.status, error.code ?? error.name);
    if (error.code === "weak_password") return jsonError(422, error.message, { password: [error.message] });
    // Supabase's email-sending quota (sign-up sends the confirmation email). No account is created.
    if (error.code === "over_email_send_rate_limit") {
      return jsonError(429, "We couldn't send your confirmation email right now because our email limit has been reached. No account was created — please try again later.");
    }
    if (error.status === 429) return jsonError(429, "Too many sign-up attempts. Please wait a few minutes and try again.");
    return jsonError(400, "We couldn't create your account. Please check your details and try again.");
  }
  // With confirmation on, an existing email returns a user with no identities
  // (Supabase hides whether the address is registered); treat both the same.
  return Response.json({ needsConfirmation: !data.session });
}
