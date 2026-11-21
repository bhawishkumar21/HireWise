import { jsonError, postgresErrorResponse } from "@/lib/api";
import { triggerN8nWebhook } from "@/lib/n8n";
import { getSupabaseAdmin } from "@/lib/supabase/admin";
import type { ApplicationStatus, DecisionResponse } from "@/lib/types";
import { decisionSchema, fieldErrorsOf } from "@/lib/validation";

/**
 * POST /api/decision  (application/json)
 * { application_id, decision: "approve" | "reject", slot_id?, mode?, meeting_link?, notes? }
 *
 * All database work runs inside the `record_hr_decision` stored procedure
 * (one transaction, row-locked slot), which:
 *   - updates applications.status (approved → scheduled, or rejected)
 *   - logs every transition to application_status_history via trigger
 *   - books the slot and inserts interview_schedules when slot_id is given
 * and returns the candidate / job / interview details forwarded to n8n.
 */
export async function POST(request: Request) {
  let json: unknown;
  try {
    json = await request.json();
  } catch {
    return jsonError(400, "Expected a JSON body.");
  }

  const parsed = decisionSchema.safeParse(json);
  if (!parsed.success) {
    return jsonError(422, "Invalid decision payload.", fieldErrorsOf(parsed.error));
  }
  const input = parsed.data;

  const { data, error } = await getSupabaseAdmin().rpc("record_hr_decision", {
    p_application_id: input.application_id,
    p_decision: input.decision,
    p_slot_id: input.slot_id ?? null,
    p_mode: input.mode,
    p_meeting_link: input.meeting_link || null,
    p_notes: input.notes || null,
    // Replace with the signed-in HR user's identity once auth is added.
    p_decided_by: "hr",
  });
  if (error) return postgresErrorResponse(error, "decision");

  const result = data as { status: ApplicationStatus } & Record<string, unknown>;

  // Payload for n8n: { event, sent_at, application_id, candidate_id, job_id, decision,
  //   status, notes, candidate{full_name,email,phone}, job{title,department},
  //   ai_overall_score, interview{start_time,end_time,interviewer_name,interviewer_email,mode,meeting_link} | null }
  const notification = await triggerN8nWebhook("hr_decision", result);

  const body: DecisionResponse = {
    application_id: input.application_id,
    status: result.status,
    notification,
  };
  return Response.json(body);
}
