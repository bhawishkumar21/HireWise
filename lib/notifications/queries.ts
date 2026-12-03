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
}

export interface NotificationListParams {
  status: EmailStatus | "all";
  type: EmailEventType | "all";
  sheets: "failed" | "all";
  page: number;
}

export function parseNotificationParams(sp: SearchParamsRecord): NotificationListParams {
  return {
    status: oneOf(param(sp, "status"), [...EMAIL_STATUSES, "all"] as const, "all"),
    type: oneOf(param(sp, "type"), [...EMAIL_EVENT_TYPES, "all"] as const, "all"),
    sheets: oneOf(param(sp, "sheets"), ["failed", "all"] as const, "all"),
    page: pageNumber(sp),
  };
}

const COLS =
  "event_id, event_type, recipient_email, recipient_name, recipient_role, status, retry_count, max_attempts, next_attempt_at, subject, provider, provider_message_id, last_error, sent_at, created_at, related_application_id, related_interview_id, related_screening_id, sync_records, sheets_status, sheets_error";

export async function listNotifications(p: NotificationListParams, pageSize = 20): Promise<Paginated<NotificationRow>> {
  let q = getSupabaseAdmin().from("email_outbox").select(COLS, { count: "exact" });
  if (p.status !== "all") q = q.eq("status", p.status);
  if (p.type !== "all") q = q.eq("event_type", p.type);
  if (p.sheets === "failed") q = q.eq("sheets_status", "failed");
  const from = (p.page - 1) * pageSize;
  const { data, error, count } = await q.order("created_at", { ascending: false }).range(from, from + pageSize - 1);
  if (error) throw new Error(`Failed to load notifications: ${error.message}`);
  return { rows: (data ?? []) as NotificationRow[], total: count ?? 0, page: p.page, pageSize };
}

export type NotificationSummary = Record<EmailStatus | "sheets_failed", number>;

export async function getNotificationSummary(): Promise<NotificationSummary> {
  const { data, error } = await getSupabaseAdmin().rpc("email_outbox_summary");
  if (error) throw new Error(`Failed to load notification summary: ${error.message}`);
  return data as NotificationSummary;
}
