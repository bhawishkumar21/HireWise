import { jsonError } from "@/lib/api";
import { recordAudit } from "@/lib/audit";
import { isResponse, requireHrApi } from "@/lib/hr-auth";
import { readJson, sameOriginOr403 } from "@/lib/request-guard";
import { getAppSettings, saveAppSettings, settingsSchema } from "@/lib/settings";
import { fieldErrorsOf } from "@/lib/validation";

/** PUT /api/settings { organization_name, contact_email, default_min_passing_score } — HR only. */
export async function PUT(request: Request) {
  const refused = sameOriginOr403(request);
  if (refused) return refused;
  const actor = await requireHrApi();
  if (isResponse(actor)) return actor;
  const json = await readJson(request);
  if (isResponse(json)) return json;
  const parsed = settingsSchema.safeParse(json);
  if (!parsed.success) return jsonError(422, "Please fix the highlighted fields.", fieldErrorsOf(parsed.error));
  const before = await getAppSettings();
  const r = await saveAppSettings(parsed.data, actor.id);
  if (!r.ok) return jsonError(503, r.error);
  const changed: Record<string, string | number | null> = {};
  for (const k of ["organization_name", "contact_email", "default_min_passing_score"] as const) {
    if (before[k] !== parsed.data[k]) changed[k] = parsed.data[k];
  }
  if (Object.keys(changed).length) await recordAudit(actor, { category: "settings", action: "settings_updated", entityType: "settings", entityId: "organization", metadata: changed });
  return Response.json({ ok: true });
}
