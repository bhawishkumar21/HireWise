import "server-only";
import { after } from "next/server";
import { notificationConfig as cfg, notificationConfigProblems } from "@/lib/notifications/config";
import { EMAIL_EVENTS, PAYLOAD_SCHEMAS, webhookPayloadSchema, workflowResultSchema, type WebhookPayload, type WorkflowResult } from "@/lib/notifications/events";
import { buildEventRecord, type OutboxRowForRecord } from "@/lib/notifications/records";
import { EMAIL_EVENT_TYPES, renderEmail, type EmailEventType, type RecipientRole } from "@/lib/notifications/templates";
import { getSupabaseAdmin } from "@/lib/supabase/admin";

/**
 * Phase 7 notification service — ONE n8n workflow, ONE webhook.
 *
 *   business change ──(DB trigger, same transaction)──▶ email_outbox (unique dedupe key)
 *   dispatchDueEmails() ──POST {event_type, email, record}──▶ n8n webhook
 *        n8n: validate → Switch(event_type) → Google Sheets upserts → Gmail → answer
 *   answer { email: sent|failed, sheets: synced|failed } ──▶ email_record_delivery()
 *
 * Dispatch runs after each relevant request (queueEmailDispatch) and every few
 * minutes from the workflow's own schedule path (POST /api/n8n/dispatch), which
 * performs the retries. A failed e-mail never undoes the business change.
 */

const LEASE_SECONDS = 300;
const REQUEST_TIMEOUT_MS = 60_000; // Sheets (up to 4 upserts) + Gmail
const CONCURRENCY = 3;

export interface DispatchSummary {
  dispatched: number;
  sent: number;
  failed: number;
  skippedReason?: string;
}

interface OutboxRow extends OutboxRowForRecord {
  id: string;
  event_id: string;
  recipient_email: string;
  recipient_name: string;
  recipient_role: RecipientRole;
  sync_records: boolean;
}

const OUTBOX_COLS =
  "id, event_id, event_type, recipient_email, recipient_name, recipient_role, payload, sync_records, related_candidate_id, related_application_id, related_interview_id, related_screening_id";

let inFlight: Promise<DispatchSummary> | null = null;

/** Sends due outbox rows to the n8n workflow. Single-flight per server process. */
export function dispatchDueEmails(limit = 25): Promise<DispatchSummary> {
  inFlight ??= runDispatch(limit).finally(() => {
    inFlight = null;
  });
  return inFlight;
}

async function runDispatch(limit: number): Promise<DispatchSummary> {
  const problems = notificationConfigProblems();
  if (problems.length > 0) return { dispatched: 0, sent: 0, failed: 0, skippedReason: problems.join(" ") };

  const db = getSupabaseAdmin();
  // Migration 0008 changes how results are recorded; dispatching against a
  // 0007-only database could re-send e-mails. Its summary has "sheets_failed".
  const { data: outboxSummary, error: sumErr } = await db.rpc("email_outbox_summary");
  if (sumErr || !outboxSummary || !("sheets_failed" in (outboxSummary as object))) {
    return { dispatched: 0, sent: 0, failed: 0, skippedReason: "Apply supabase/migrations/0008_phase7_single_workflow.sql — e-mails stay queued until then." };
  }
  const { data, error } = await db.rpc("email_claim_due", { p_limit: limit, p_lease_seconds: LEASE_SECONDS, p_max_age_hours: cfg.maxAgeHours() });
  if (error) throw new Error(`email_claim_due failed: ${error.message}`);
  const claimed = (data ?? []) as { event_id: string; event_type: EmailEventType; attempt_token: string; attempt: number }[];

  const summary: DispatchSummary = { dispatched: claimed.length, sent: 0, failed: 0 };
  for (let i = 0; i < claimed.length; i += CONCURRENCY) {
    await Promise.all(
      claimed.slice(i, i + CONCURRENCY).map(async (c) => {
        const status = await deliverOne(c).catch((err: unknown) => {
          console.error("[notifications] deliver failed:", err);
          return "error";
        });
        if (status === "sent") summary.sent++;
        else summary.failed++;
      }),
    );
  }
  return summary;
}

async function deliverOne(c: { event_id: string; attempt_token: string; attempt: number }): Promise<string> {
  const db = getSupabaseAdmin();
  const { data: row, error } = await db.from("email_outbox").select(OUTBOX_COLS).eq("event_id", c.event_id).maybeSingle<OutboxRow>();
  if (error || !row) throw new Error(`email_outbox read failed: ${error?.message ?? "row missing"}`);

  const built = await buildPayload(row, c.attempt_token, c.attempt, true);
  if (!built.ok) {
    // Bad stored data can never succeed: record a permanent failure.
    return record(c, { email: { status: "failed", error: built.error, permanent: true }, sheets: { status: "skipped" } }, null);
  }

  const answer = await postToWorkflow(built.payload);
  if (answer.kind === "not_reached") {
    const { data: s } = await db.rpc("email_dispatch_failed", { p_event_id: c.event_id, p_token: c.attempt_token, p_error: answer.error });
    return String(s ?? "retry_scheduled");
  }
  if (answer.kind === "unknown") {
    // n8n may have sent it: leave the attempt open; the lease expiry marks it
    // "outcome unknown" and it is never re-sent automatically.
    console.warn(`[notifications] no usable answer for ${c.event_id}: ${answer.error}`);
    return "unknown";
  }
  return record(c, answer.result, built.payload);
}

async function record(c: { event_id: string; attempt_token: string }, result: Pick<WorkflowResult, "email" | "sheets">, payload: WebhookPayload | null) {
  const e = result.email;
  const outcome = e.status === "sent" ? "sent" : e.status === "skipped" ? "permanent" : e.permanent ? "permanent" : "temporary";
  const { data, error } = await getSupabaseAdmin().rpc("email_record_delivery", {
    p_event_id: c.event_id,
    p_token: c.attempt_token,
    p_outcome: outcome,
    p_provider_message_id: e.message_id ?? null,
    p_error: e.status === "sent" ? null : scrub(e.error ?? (e.status === "skipped" ? "The workflow skipped the e-mail" : "Gmail failure")),
    p_subject: payload?.email?.subject ?? null,
    p_template: payload?.email?.template ?? null,
    p_sheets_status: result.sheets.status,
    p_sheets_error: result.sheets.error ? scrub(result.sheets.error) : null,
  });
  if (error) throw new Error(`email_record_delivery failed: ${error.message}`);
  return (data as { status: string }).status;
}

/* ------------------------------------------------------------ payload */

type Built = { ok: true; payload: WebhookPayload } | { ok: false; error: string };

async function buildPayload(row: OutboxRow, token: string, attempt: number, deliverEmail: boolean): Promise<Built> {
  if (!EMAIL_EVENT_TYPES.includes(row.event_type)) return { ok: false, error: `Unknown event type ${row.event_type}` };
  const stored = PAYLOAD_SCHEMAS[row.event_type].safeParse(row.payload);
  if (!stored.success) {
    const i = stored.error.issues[0];
    return { ok: false, error: `Invalid stored payload: ${i?.path.join(".")} ${i?.message}` };
  }
  const testMode = cfg.deliveryMode() === "test";
  const rendered = renderEmail(row.event_type, row.payload, {
    appUrl: cfg.appUrl(),
    orgTimezone: cfg.orgTimezone(),
    recipientName: row.recipient_name,
    recipientRole: row.recipient_role,
    redirectedFrom: testMode ? row.recipient_email : undefined,
  });
  const record = await buildEventRecord(row);
  const payload = {
    source: "hirewise" as const,
    event_id: row.event_id,
    event_type: EMAIL_EVENTS[row.event_type].webhookType,
    attempt_token: token,
    attempt,
    sent_at: new Date().toISOString(),
    test_mode: testMode,
    recipient_role: row.recipient_role,
    deliver_email: deliverEmail,
    sync_records: row.sync_records,
    email: deliverEmail
      ? {
          to: testMode ? cfg.testRecipient()! : row.recipient_email,
          to_name: testMode ? "HireWise test inbox" : row.recipient_name,
          subject: rendered.subject,
          html: rendered.html,
          sender_name: cfg.senderName(),
          reply_to: cfg.replyTo() ?? null,
          template: rendered.template,
        }
      : null,
    record,
  };
  const checked = webhookPayloadSchema.safeParse(payload);
  if (!checked.success) {
    const i = checked.error.issues[0];
    return { ok: false, error: `Payload failed validation: ${i?.path.join(".")} ${i?.message}` };
  }
  return { ok: true, payload: checked.data };
}

type Answer =
  | { kind: "ok"; result: WorkflowResult }
  | { kind: "not_reached"; error: string }
  | { kind: "unknown"; error: string };

/** POSTs to the single webhook. Distinguishes "never reached n8n" (safe to retry) from "no usable answer" (may have sent). */
async function postToWorkflow(payload: WebhookPayload): Promise<Answer> {
  let res: Response;
  try {
    res = await fetch(cfg.n8nWebhookUrl()!, {
      method: "POST",
      headers: { "content-type": "application/json", "x-hirewise-secret": cfg.n8nWebhookSecret()! },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      cache: "no-store",
    });
  } catch (err) {
    const code = (err as { cause?: { code?: string } })?.cause?.code ?? "";
    // Failed before the request was delivered: retrying cannot duplicate.
    if (["ECONNREFUSED", "ENOTFOUND", "EAI_AGAIN", "ECONNRESET_BEFORE_SEND", "EHOSTUNREACH", "ENETUNREACH", "UND_ERR_CONNECT_TIMEOUT"].includes(code)) {
      return { kind: "not_reached", error: `${code} (is n8n running?)` };
    }
    return { kind: "unknown", error: err instanceof Error ? `${err.name}: ${err.message}` : "network error" };
  }
  // Rejected before any processing: safe to retry (fix config first).
  if (res.status === 403) return { kind: "not_reached", error: "HTTP 403 (webhook secret rejected)" };
  if (res.status === 404) return { kind: "not_reached", error: "HTTP 404 (is the workflow published? check N8N_WEBHOOK_URL)" };
  const body = await res.json().catch(() => null);
  if (res.status === 400) return { kind: "ok", result: { event_id: payload.event_id, email: { status: "failed", permanent: true, error: `Rejected by workflow validation: ${JSON.stringify(body?.errors ?? body).slice(0, 400)}` }, sheets: { status: "skipped" } } };
  if (!res.ok) return { kind: "unknown", error: `HTTP ${res.status}` };
  const parsed = workflowResultSchema.safeParse(body);
  if (!parsed.success) return { kind: "unknown", error: `Unexpected answer: ${JSON.stringify(body).slice(0, 200)}` };
  if (parsed.data.duplicate) return { kind: "unknown", error: "workflow reported a repeated delivery of this attempt" };
  return { kind: "ok", result: parsed.data };
}

/* ------------------------------------------------------------- resync */

/** HR "Resync records": re-runs only the Google Sheets part of an event (no e-mail). */
export async function resyncRecords(eventId: string, actorId: string): Promise<{ ok: true; status: "synced" | "failed"; error?: string } | { ok: false; status: number; error: string }> {
  const problems = notificationConfigProblems().filter((p) => !p.includes("EMAIL_TEST_RECIPIENT"));
  if (problems.length > 0) return { ok: false, status: 503, error: problems[0] };
  const db = getSupabaseAdmin();
  const { data: row, error } = await db.from("email_outbox").select(OUTBOX_COLS).eq("event_id", eventId).maybeSingle<OutboxRow>();
  if (error) throw new Error(error.message);
  if (!row) return { ok: false, status: 404, error: "Notification not found." };
  if (!row.sync_records) return { ok: false, status: 409, error: "This notification does not write Google Sheets records." };

  const built = await buildPayload(row, crypto.randomUUID(), 1, false);
  if (!built.ok) return { ok: false, status: 422, error: built.error };
  const answer = await postToWorkflow(built.payload);
  if (answer.kind !== "ok") return { ok: false, status: 502, error: `n8n: ${answer.error}` };

  const status = answer.result.sheets.status === "synced" ? "synced" : "failed";
  const sheetsError = status === "failed" ? scrub(answer.result.sheets.error ?? "Google Sheets update failed") : null;
  const { error: recErr } = await db.rpc("email_record_sheets", { p_event_id: eventId, p_actor: actorId, p_sheets_status: status, p_sheets_error: sheetsError });
  if (recErr) throw new Error(recErr.message);
  return { ok: true, status, error: sheetsError ?? undefined };
}

/* -------------------------------------------------------------- helpers */

/**
 * Kick dispatch after the current response is sent. Business code calls this
 * after a successful change; failures here never affect the response.
 */
export function queueEmailDispatch() {
  try {
    after(async () => {
      try {
        const r = await dispatchDueEmails();
        if (r.failed) console.warn(`[notifications] ${r.failed} e-mail(s) not sent this round; see HR → Notifications.`);
      } catch (err) {
        console.error("[notifications] dispatch failed:", err);
      }
    });
  } catch (err) {
    console.error("[notifications] could not schedule dispatch:", err);
  }
}

/** Provider errors can echo tokens or long dumps; keep the useful part. */
function scrub(message: string) {
  return message
    .replace(/(api[-_ ]?key|password|pass|token|authorization|bearer)\s*[:=]?\s*[A-Za-z0-9._\-]{12,}/gi, "$1 [redacted]")
    .replace(/\s+/g, " ")
    .slice(0, 1000);
}
