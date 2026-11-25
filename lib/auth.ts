import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { createUserClient } from "@/lib/supabase/user";

export interface SessionUser {
  id: string;
  email: string;
  fullName: string;
}

/**
 * The signed-in user, verified with Supabase Auth (getUser() checks the JWT
 * with the auth server rather than trusting the cookie). null when signed out.
 */
export async function getSessionUser(): Promise<SessionUser | null> {
  const supabase = await createUserClient();
  const { data, error } = await supabase.auth.getUser();
  if (error || !data.user) return null;
  const meta = (data.user.user_metadata ?? {}) as { full_name?: string };
  return { id: data.user.id, email: data.user.email ?? "", fullName: meta.full_name ?? "" };
}

export interface CandidateSession {
  user: SessionUser;
  /** RLS-bound client: the database itself limits it to this candidate's rows. */
  client: SupabaseClient;
  candidateId: string;
}

export type CandidateSessionResult =
  | { ok: true; session: CandidateSession }
  | { ok: false; reason: "signed_out" }
  | { ok: false; reason: "no_profile"; message: string };

/**
 * Resolves the signed-in candidate. The candidate id always comes from the
 * session (via claim_candidate_profile()), never from the request.
 */
export async function getCandidateSession(): Promise<CandidateSessionResult> {
  const client = await createUserClient();
  const { data, error } = await client.auth.getUser();
  if (error || !data.user) return { ok: false, reason: "signed_out" };

  const meta = (data.user.user_metadata ?? {}) as { full_name?: string };
  const user: SessionUser = { id: data.user.id, email: data.user.email ?? "", fullName: meta.full_name ?? "" };

  const claim = await client.rpc("claim_candidate_profile");
  if (claim.error || !claim.data) {
    return {
      ok: false,
      reason: "no_profile",
      message:
        claim.error?.code === "HR409" || claim.error?.code === "HR403"
          ? claim.error.message
          : "Your candidate profile could not be loaded. Please try again.",
    };
  }
  return { ok: true, session: { user, client, candidateId: claim.data as string } };
}
