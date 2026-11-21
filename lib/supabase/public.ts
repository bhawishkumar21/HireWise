import "server-only";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { env } from "@/lib/env";

let publicClient: SupabaseClient | undefined;

/**
 * Anon-key client. Subject to Row Level Security: it can only read open jobs,
 * their skills and departments (see schema.sql §6). Used for the public
 * application portal so it never touches privileged data.
 */
export function getSupabasePublic(): SupabaseClient {
  publicClient ??= createClient(env.supabaseUrl(), env.supabaseAnonKey(), {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
  return publicClient;
}
