import "server-only";
import { createHash, timingSafeEqual } from "node:crypto";
import { jsonError } from "@/lib/api";
import { notificationConfig } from "@/lib/notifications/config";

/**
 * Authenticates n8n → HireWise calls (the workflow's schedule path calls
 * POST /api/n8n/dispatch with Authorization: Bearer <HIREWISE_CALLBACK_SECRET>).
 * Returns an error Response, or null when the caller is n8n.
 * Constant-time comparison; the secret is never echoed or logged.
 */
export function verifyN8nRequest(request: Request): Response | null {
  const secret = notificationConfig.callbackSecret();
  if (!secret) return jsonError(503, "HIREWISE_CALLBACK_SECRET is not configured on the HireWise server.");
  const header = request.headers.get("authorization") ?? "";
  const given = header.startsWith("Bearer ") ? header.slice(7).trim() : "";
  const digest = (s: string) => createHash("sha256").update(s).digest();
  if (!given || !timingSafeEqual(digest(given), digest(secret))) return jsonError(401, "Invalid or missing n8n credentials.");
  return null;
}

