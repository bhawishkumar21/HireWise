import "server-only";
import type { HrActor } from "@/lib/hr-auth";
import { getSupabaseAdmin } from "@/lib/supabase/admin";

/*
 * Phase 8 audit trail for HR actions that had no history before (jobs, user
 * accounts, settings, report exports). Pipeline moves and interview actions
 * are already recorded by the database (application_status_history,
 * interview_history) and are shown alongside these in the activity log.
 *
 * Written only here, on the server, with the service role. The table is
 * append-only (trigger) and the API grants no insert/update/delete.
 */

export type AuditCategory = "jobs" | "users" | "settings" | "reports";

export interface AuditEntry {
  category: AuditCategory;
  action: string; // e.g. "job_created"
  entityType: string; // e.g. "job"
  entityId?: string | null;
  /** Short, non-sensitive context: titles, simple old/new values. */
  metadata?: Record<string, string | number | boolean | null>;
}

/**
 * Records an action. Never throws: the change itself has already succeeded, so
 * a missing table (migration 0009 not run yet) or a transient error is logged
 * and the request carries on.
 */
export async function recordAudit(actor: Pick<HrActor, "id" | "fullName">, entry: AuditEntry): Promise<boolean> {
  const { error } = await getSupabaseAdmin()
    .from("audit_logs")
    .insert({
      actor_id: actor.id,
      actor_name: actor.fullName.slice(0, 160),
      category: entry.category,
      action: entry.action,
      entity_type: entry.entityType,
      entity_id: entry.entityId ?? null,
      metadata: entry.metadata ?? {},
    });
  if (error) {
    console.warn("[audit] not recorded:", entry.action, error.code ?? "", error.message);
    return false;
  }
  return true;
}

/** True once migration 0009 has been applied. */
export async function isAuditAvailable(): Promise<boolean> {
  const { error } = await getSupabaseAdmin().from("audit_logs").select("id", { head: true, count: "exact" }).limit(1);
  return !error;
}
