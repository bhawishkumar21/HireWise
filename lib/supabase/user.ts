import "server-only";
import { createServerClient } from "@supabase/ssr";
import type { SupabaseClient } from "@supabase/supabase-js";
import { cookies } from "next/headers";
import { connection } from "next/server";
import { env } from "@/lib/env";

/**
 * Supabase client acting AS the signed-in user (anon key + session cookie).
 * Every query it makes is subject to Row Level Security, so a candidate can
 * only ever reach their own rows and storage objects.
 */
export async function createUserClient(): Promise<SupabaseClient> {
  // Supabase Auth reads the clock (Date.now) to check session expiry. With
  // Cache Components + partial prefetching, a subtree that only reads cookies
  // can still be prerendered, which rejects the clock read. connection() keeps
  // every session-dependent render at request time (no-op in route handlers).
  await connection();
  const cookieStore = await cookies();
  return createServerClient(env.supabaseUrl(), env.supabaseAnonKey(), {
    cookies: {
      getAll: () => cookieStore.getAll(),
      setAll: (toSet) => {
        try {
          for (const { name, value, options } of toSet) cookieStore.set(name, value, options);
        } catch {
          // Called from a Server Component, where cookies are read-only.
          // proxy.ts refreshes the session on the next request instead.
        }
      },
    },
  });
}
