import { z } from "zod";
import { jsonError } from "@/lib/api";
import { callbackUrl } from "@/lib/auth-redirect";
import { createUserClient } from "@/lib/supabase/user";
import { fieldErrorsOf } from "@/lib/validation";

const bodySchema = z.object({
  email: z
    .string()
    .trim()
    .toLowerCase()
    .pipe(z.email({ error: "Enter a valid email address" })),
});

const SENT =
  "If an unconfirmed account exists for that address, we've sent a new confirmation link. Open it in this browser.";

/**
 * POST /api/auth/resend-confirmation { email }
 * Sends a fresh sign-up confirmation e-mail. The answer is the same whether
 * or not the address has an (unconfirmed) account, so it can't be used to
 * discover accounts. Supabase applies its own e-mail rate limits.
 */
export async function POST(request: Request) {
  let json: unknown;
  try {
    json = await request.json();
  } catch {
    return jsonError(400, "Expected a JSON body.");
  }
  const parsed = bodySchema.safeParse(json);
  if (!parsed.success)
    return jsonError(
      422,
      "Please fix the highlighted fields.",
      fieldErrorsOf(parsed.error),
    );

  const supabase = await createUserClient();
  const { error } = await supabase.auth.resend({
    type: "signup",
    email: parsed.data.email,
    // PKCE: the verifier cookie is set in this browser, so the new link signs the user straight in here.
    options: {
      emailRedirectTo: callbackUrl(
        new URL(request.url).origin,
        "email",
        "/portal/dashboard",
      ),
    },
  });
  if (error?.status === 429 || error?.code === "over_email_send_rate_limit") {
    return jsonError(
      429,
      "Too many emails were requested. Please wait a few minutes and try again.",
    );
  }
  if (error) console.warn("[auth:resend]", error.code ?? error.status);
  return Response.json({ ok: true, message: SENT });
}
