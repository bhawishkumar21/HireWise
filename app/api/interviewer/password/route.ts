import { z } from "zod";
import { jsonError } from "@/lib/api";
import { readJson } from "@/lib/applications/api";
import { signUpSchema } from "@/lib/candidates/validation";
import { requireInterviewerApi } from "@/lib/interviews/interviewer";
import { sameOriginOr403 } from "@/lib/request-guard";
import { fieldErrorsOf } from "@/lib/validation";

const schema = z
  .object({ password: signUpSchema.shape.password, confirm: z.string() })
  .refine((v) => v.password === v.confirm, { path: ["confirm"], error: "The passwords don't match" });

/**
 * POST { password, confirm } — the signed-in interviewer sets their own
 * password (after an invitation link) or changes it. Supabase stores only a
 * hash; HireWise never sees it again. Active interviewers only.
 */
export async function POST(request: Request) {
  const refused = sameOriginOr403(request);
  if (refused) return refused;
  const session = await requireInterviewerApi();
  if (session instanceof Response) return session;
  const json = await readJson(request);
  if (json instanceof Response) return json;
  const parsed = schema.safeParse(json);
  if (!parsed.success) return jsonError(422, "Please fix the highlighted fields.", fieldErrorsOf(parsed.error));

  const { error } = await session.client.auth.updateUser({ password: parsed.data.password, data: { needs_password: false } });
  if (error) {
    console.warn("[interviewer:password]", error.status, error.code ?? error.name);
    if (error.code === "same_password") return jsonError(422, "Choose a password different from your current one.", { password: ["Choose a different password"] });
    if (error.code === "weak_password") return jsonError(422, error.message, { password: [error.message] });
    if (error.code === "reauthentication_needed") return jsonError(403, "For security, sign out and sign in again before changing your password.");
    if (error.status === 429) return jsonError(429, "Too many attempts. Please wait a moment and try again.");
    return jsonError(502, "Your password could not be saved. Please try again.");
  }
  return Response.json({ ok: true });
}
