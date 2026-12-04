import "server-only";
import { z } from "zod";
import { getSupabaseAdmin } from "@/lib/supabase/admin";

export interface AppSettings {
  organization_name: string;
  contact_email: string | null;
  default_min_passing_score: number;
  updated_at: string | null;
  /** False until migration 0009 has been applied (defaults are shown). */
  stored: boolean;
}

export const DEFAULT_SETTINGS: AppSettings = {
  organization_name: "HireWise",
  contact_email: null,
  default_min_passing_score: 70,
  updated_at: null,
  stored: false,
};

export const settingsSchema = z.object({
  organization_name: z.string().trim().min(1, { error: "Enter the organization name" }).max(120, { error: "Keep the name under 120 characters" }),
  contact_email: z.preprocess(
    (v) => (typeof v === "string" && v.trim() === "" ? null : v),
    z.string().trim().toLowerCase().max(254).pipe(z.email({ error: "Enter a valid email address" })).nullable(),
  ),
  default_min_passing_score: z.coerce
    .number({ error: "Enter a number from 0 to 100" })
    .int({ error: "Use a whole number" })
    .min(0, { error: "Use a number from 0 to 100" })
    .max(100, { error: "Use a number from 0 to 100" }),
});
export type SettingsInput = z.output<typeof settingsSchema>;

export async function getAppSettings(): Promise<AppSettings> {
  const { data, error } = await getSupabaseAdmin()
    .from("app_settings")
    .select("organization_name, contact_email, default_min_passing_score, updated_at")
    .eq("id", true)
    .maybeSingle();
  if (error || !data) return DEFAULT_SETTINGS;
  return { ...(data as Omit<AppSettings, "stored">), stored: true };
}

export async function saveAppSettings(input: SettingsInput, actorId: string): Promise<{ ok: true } | { ok: false; error: string }> {
  const { error } = await getSupabaseAdmin()
    .from("app_settings")
    .upsert({ id: true, ...input, updated_by: actorId, updated_at: new Date().toISOString() }, { onConflict: "id" });
  if (error) {
    console.error("[settings:save]", error.code, error.message);
    return { ok: false, error: error.code === "PGRST205" || error.code === "42P01" ? "Settings can't be saved until the Phase 8 database update (0009) has been run." : "Settings could not be saved." };
  }
  return { ok: true };
}
