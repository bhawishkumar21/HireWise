import "server-only";
import { oneOf, pageNumber, param, type SearchParamsRecord } from "@/lib/list-params";
import { EMAIL_EVENT_TYPES, type EmailEventType, type RecipientRole } from "@/lib/notifications/templates";
import { getSupabaseAdmin } from "@/lib/supabase/admin";
import type { Paginated } from "@/lib/types";

/* HR-only reads (service role, after requireHrPage). The outbox has no
   policies for anon/authenticated, so this is the only way to read it. */

export const EMAIL_STATUSES = ["pending", "processing", "retry_scheduled", "sent", "failed", "skipped"] as const;
export type EmailStatus = (typeof EMAIL_STATUSES)[number];

export interface NotificationRow {
  event_id: string;
  event_type: EmailEventType;
  recipient_email: string;
  recipient_name: string;
  recipient_role: RecipientRole;
  status: EmailStatus;
  retry_count: number;
  max_attempts: number;
  next_attempt_at: string;
  subject: string | null;
  provider: string | null;
  provider_message_id: string | null;
  last_error: string | null;
  sent_at: string | null;
  created_at: string;
  related_application_id: string | null;
  related_interview_id: string | null;
  related_screening_id: string | null;
  sync_records: boolean;
  sheets_status: "pending" | "synced" | "failed" | "skipped";
  sheets_error: string | null;
  related_candidate_id: string | null;
  /** Filled in by listNotifications (candidate name, when the e-mail is about one). */
  candidate_name?: string | null;
}

export interface NotificationListParams {
  status: EmailStatus | "all";
  type: EmailEventType | "all";
  sheets: "failed" | "all";
  /** Queued between these days (YYYY-MM-DD, UTC, inclusive). */
  from: string | null;
  to: string | null;
  page: number;
}

const DAY = /^\d{4}-\d{2}-\d{2}$/;

export function parseNotificationParams(sp: SearchParamsRecord): NotificationListParams {
  return {
    status: oneOf(param(sp, "status"), [...EMAIL_STATUSES, "all"] as const, "all"),
    type: oneOf(param(sp, "type"), [...EMAIL_EVENT_TYPES, "all"] as const, "all"),
    sheets: oneOf(param(sp, "sheets"), ["failed", "all"] as const, "all"),
    from: DAY.test(param(sp, "from")) ? param(sp, "from") : null,
    to: DAY.test(param(sp, "to")) ? param(sp, "to") : null,
    page: pageNumber(sp),
  };
}

const COLS =
  "event_id, event_type, recipient_email, recipient_name, recipient_role, status, retry_count, max_attempts, next_attempt_at, subject, provider, provider_message_id, last_error, sent_at, created_at, related_application_id, related_interview_id, related_screening_id, sync_records, sheets_status, sheets_error, related_candidate_id";

export async function listNotifications(p: NotificationListParams, pageSize = 20): Promise<Paginated<NotificationRow>> {
  let q = getSupabaseAdmin().from("email_outbox").select(COLS, { count: "exact" });
  if (p.status !== "all") q = q.eq("status", p.status);
  if (p.type !== "all") q = q.eq("event_type", p.type);
  if (p.sheets === "failed") q = q.eq("sheets_status", "failed");
  if (p.from) q = q.gte("created_at", `${p.from}T00:00:00Z`);
  if (p.to) q = q.lt("created_at", new Date(new Date(`${p.to}T00:00:00Z`).getTime() + 864e5).toISOString());
  const from = (p.page - 1) * pageSize;
  const { data, error, count } = await q.order("created_at", { ascending: false }).range(from, from + pageSize - 1);
  if (error && error.code !== "PGRST103") throw new Error(`Failed to load notifications: ${error.message}`);
  const rows = (data ?? []) as NotificationRow[];
  const ids = [...new Set(rows.map((r) => r.related_candidate_id).filter((x): x is string => !!x))];
  if (ids.length) {
    const { data: cands } = await getSupabaseAdmin().from("candidates").select("candidate_id, full_name").in("candidate_id", ids);
    const names = new Map((cands ?? []).map((c) => [c.candidate_id as string, c.full_name as string]));
    for (const r of rows) r.candidate_name = r.related_candidate_id ? (names.get(r.related_candidate_id) ?? null) : null;
  }
  return { rows, total: count ?? 0, page: p.page, pageSize };
}

export type NotificationSummary = Record<EmailStatus | "sheets_failed", number>;

export async function getNotificationSummary(): Promise<NotificationSummary> {
  const { data, error } = await getSupabaseAdmin().rpc("email_outbox_summary");
  if (error) throw new Error(`Failed to load notification summary: ${error.message}`);
  return data as NotificationSummary;
}
