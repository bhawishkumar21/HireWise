import "server-only";

/**
 * Server-side environment access. Values are read lazily (at call time, not at
 * import time) so that `next build` does not fail when .env.local is absent.
 */
function required(name: string): string {
  const value = process.env[name];
  if (!value) {
    throw new Error(
      `Missing environment variable ${name}. Copy .env.example to .env.local and fill it in.`,
    );
  }
  return value;
}

function optional(name: string): string | undefined {
  const value = process.env[name];
  return value ? value : undefined;
}

export const env = {
  supabaseUrl: () => required("NEXT_PUBLIC_SUPABASE_URL"),
  supabaseAnonKey: () => required("NEXT_PUBLIC_SUPABASE_ANON_KEY"),
  supabaseServiceRoleKey: () => required("SUPABASE_SERVICE_ROLE_KEY"),
  n8nParseResumeWebhook: () => optional("N8N_WEBHOOK_PARSE_RESUME"),
  n8nHrDecisionWebhook: () => optional("N8N_WEBHOOK_HR_DECISION"),
  n8nWebhookSecret: () => optional("N8N_WEBHOOK_SECRET"),
  geminiApiKey: () => optional("GEMINI_API_KEY"),
  /** Overridable without code changes, e.g. when Google retires a model. */
  geminiModel: () => optional("GEMINI_MODEL") ?? "gemini-3.5-flash",
  geminiTimeoutMs: () => Number(optional("GEMINI_TIMEOUT_MS") ?? 90_000),
} as const;
