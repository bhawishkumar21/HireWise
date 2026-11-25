import "server-only";
import { redirect } from "next/navigation";
import { getCandidateSession, type CandidateSession } from "@/lib/auth";

/**
 * For portal pages: the signed-in candidate, or a redirect to sign-in.
 * Returns an error message when signed in but the profile can't be claimed.
 */
export async function requireCandidate(returnTo: string): Promise<{ session: CandidateSession } | { error: string }> {
  const res = await getCandidateSession();
  if (res.ok) return { session: res.session };
  if (res.reason === "signed_out") redirect(`/portal/sign-in?next=${encodeURIComponent(returnTo)}`);
  return { error: res.message };
}
