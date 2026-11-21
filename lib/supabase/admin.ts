import "server-only";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { env } from "@/lib/env";

let adminClient: SupabaseClient | undefined;

/**
 * Service-role client. Bypasses Row Level Security, so it must only ever run
 * on the server (route handlers, server components). `server-only` enforces it.
 */
export function getSupabaseAdmin(): SupabaseClient {
  adminClient ??= createClient(env.supabaseUrl(), env.supabaseServiceRoleKey(), {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
  return adminClient;
}

export const RESUME_BUCKET = "resumes";
