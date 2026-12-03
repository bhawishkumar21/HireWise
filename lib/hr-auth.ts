import "server-only";
import { redirect } from "next/navigation";
import { jsonError } from "@/lib/api";
import { createUserClient } from "@/lib/supabase/user";

export interface HrActor {
  id: string;
  email: string;
  fullName: string;
  role: "hr" | "admin";
}

/**
 * The signed-in HR user, or null. The session is verified with Supabase Auth
 * and the role is read from profiles (RLS: users can read their own profile).
 */
export async function getHrActor(): Promise<HrActor | null> {
  const supabase = await createUserClient();
  const { data, error } = await supabase.auth.getUser();
  if (error || !data.user) return null;
  const { data: profile } = await supabase.from("profiles").select("id, email, full_name, role").eq("id", data.user.id).maybeSingle();
  if (!profile || (profile.role !== "hr" && profile.role !== "admin")) return null;
  return { id: profile.id, email: profile.email, fullName: profile.full_name || profile.email, role: profile.role };
}

/** For HR route handlers: the actor, or a 401/403 JSON response. */
export async function requireHrApi(): Promise<HrActor | Response> {
  const supabase = await createUserClient();
  const { data } = await supabase.auth.getUser();
  if (!data.user) return jsonError(401, "Sign in with an HR account to continue.");
  const actor = await getHrActor();
  return actor ?? jsonError(403, "This account doesn't have HR access.");
}

/** For HR pages (inside Suspense): the actor, or a redirect to HR sign-in. */
export async function requireHrPage(): Promise<HrActor> {
  const actor = await getHrActor();
  if (!actor) redirect("/hr-sign-in");
  return actor;
}

export const isResponse = (x: unknown): x is Response => x instanceof Response;
