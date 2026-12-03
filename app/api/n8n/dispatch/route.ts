import { jsonError } from "@/lib/api";
import { verifyN8nRequest } from "@/lib/notifications/n8n-auth";
import { dispatchDueEmails } from "@/lib/notifications/service";

/**
 * POST /api/n8n/dispatch   (n8n only — schedule path of "HireWise — Centralized Email &
 * Candidate Automation", every 5 minutes). Sends due events (new ones whose instant
 * dispatch failed, and scheduled retries) to the workflow's webhook.
 */
export async function POST(request: Request) {
  const denied = verifyN8nRequest(request);
  if (denied) return denied;
  try {
    return Response.json(await dispatchDueEmails(50));
  } catch (err) {
    console.error("[n8n:dispatch]", err);
    return jsonError(500, "Dispatch failed. Check the server log.");
  }
}
