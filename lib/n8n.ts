import "server-only";
import { env } from "@/lib/env";
import type { NotificationResult } from "@/lib/types";

const WEBHOOK_TIMEOUT_MS = 8_000;

type WebhookKind = "parse_resume" | "hr_decision";

/**
 * POSTs a JSON payload to an n8n webhook. Never throws: a webhook outage must
 * not roll back a committed database change, so the caller just reports the
 * outcome ("sent" | "failed" | "skipped" when the URL is not configured).
 */
export async function triggerN8nWebhook(
  kind: WebhookKind,
  payload: Record<string, unknown>,
): Promise<NotificationResult> {
  const url = kind === "parse_resume" ? env.n8nParseResumeWebhook() : env.n8nHrDecisionWebhook();
  if (!url) {
    console.warn(`[n8n] ${kind} webhook URL is not configured — skipping.`);
    return "skipped";
  }

  const headers: Record<string, string> = { "content-type": "application/json" };
  const secret = env.n8nWebhookSecret();
  if (secret) headers["x-webhook-secret"] = secret;

  try {
    const res = await fetch(url, {
      method: "POST",
      headers,
      body: JSON.stringify({ event: kind, sent_at: new Date().toISOString(), ...payload }),
      signal: AbortSignal.timeout(WEBHOOK_TIMEOUT_MS),
      cache: "no-store",
    });
    if (!res.ok) {
      console.error(`[n8n] ${kind} webhook responded ${res.status}: ${await res.text().catch(() => "")}`);
      return "failed";
    }
    return "sent";
  } catch (err) {
    console.error(`[n8n] ${kind} webhook error:`, err);
    return "failed";
  }
}
