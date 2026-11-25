import { createUserClient } from "@/lib/supabase/user";

/** POST /api/auth/sign-out — clears the session cookie. */
export async function POST() {
  const supabase = await createUserClient();
  await supabase.auth.signOut();
  return Response.json({ ok: true });
}
