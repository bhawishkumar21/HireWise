import "server-only";

/**
 * Phase 7 notification settings (single n8n workflow: Gmail + Google Sheets).
 * Server-only: none are NEXT_PUBLIC_, so the webhook URL and secrets never
 * reach the browser bundle.
 */
const read = (name: string) => process.env[name]?.trim() || undefined;

export type DeliveryMode = "test" | "live";

export const notificationConfig = {
  /** The ONE n8n webhook, e.g. http://localhost:5678/webhook/hirewise/events */
  n8nWebhookUrl: () => read("N8N_WEBHOOK_URL"),
  /** Sent to n8n as X-HireWise-Secret (n8n Header Auth credential on the Webhook node). */
  n8nWebhookSecret: () => read("N8N_WEBHOOK_SECRET"),
  /** n8n's schedule path calls POST /api/n8n/dispatch with "Authorization: Bearer <this>". */
  callbackSecret: () => read("HIREWISE_CALLBACK_SECRET"),
  /** Display name on Gmail messages. The address is the connected Gmail account. */
  senderName: () => read("EMAIL_FROM_NAME") ?? "HireWise",
  replyTo: () => read("EMAIL_REPLY_TO"),
  /**
   * "test" (default) redirects EVERY e-mail to EMAIL_TEST_RECIPIENT. Real
   * candidates are only e-mailed after EMAIL_DELIVERY_MODE=live is set.
   */
  deliveryMode: (): DeliveryMode => (read("EMAIL_DELIVERY_MODE") === "live" ? "live" : "test"),
  testRecipient: () => read("EMAIL_TEST_RECIPIENT")?.toLowerCase(),
  /** Public URL of this app, used for links in e-mails. */
  appUrl: () => (read("HIREWISE_APP_URL") ?? "http://localhost:3000").replace(/\/+$/, ""),
  /** Queued e-mails older than this are skipped instead of sent late. */
  maxAgeHours: () => clampInt(read("EMAIL_MAX_AGE_HOURS"), 72, 1, 24 * 30),
  orgTimezone: () => read("NEXT_PUBLIC_HIREWISE_TIMEZONE") ?? "UTC",
} as const;

function clampInt(raw: string | undefined, fallback: number, min: number, max: number) {
  const n = Number(raw);
  return Number.isInteger(n) ? Math.min(Math.max(n, min), max) : fallback;
}

/** Problems that stop dispatching; shown on the HR notifications page. */
export function notificationConfigProblems(): string[] {
  const c = notificationConfig;
  const out: string[] = [];
  const url = c.n8nWebhookUrl();
  if (!url) out.push("N8N_WEBHOOK_URL is not set — e-mails stay queued.");
  else if (!/^https?:\/\/.+/.test(url)) out.push("N8N_WEBHOOK_URL must be an http(s) URL.");
  if (!c.n8nWebhookSecret()) out.push("N8N_WEBHOOK_SECRET is not set — e-mails stay queued.");
  if (c.deliveryMode() === "test" && !c.testRecipient()) out.push("Test mode is on but EMAIL_TEST_RECIPIENT is not set — e-mails stay queued.");
  return out;
}
