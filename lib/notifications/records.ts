import "server-only";
import { STATUS_META } from "@/lib/format";
import { notificationConfig as cfg } from "@/lib/notifications/config";
import type { EventRecord } from "@/lib/notifications/events";
import type { EmailEventType } from "@/lib/notifications/templates";
import { getSupabaseAdmin } from "@/lib/supabase/admin";
import type { ApplicationStatus } from "@/lib/types";

/*
 * Facts written to the "HireWise Recruitment Records" Google Sheet.
 *
 * Supabase stays the source of truth: these are built from the event snapshot
 * (what the e-mail says) plus a few current values (phone, resume file name,
 * AI score). Only what HR needs in a record — never resume contents, AI
 * analysis, HR notes, feedback or rejection reasons.
 *
 * Formats: dates "YYYY-MM-DD", timestamps "YYYY-MM-DD HH:mm" in the
 * organisation time zone (NEXT_PUBLIC_HIREWISE_TIMEZONE); interview date/time
 * in the interview's own zone (with the zone in its own column).
 */

export interface OutboxRowForRecord {
  event_type: EmailEventType;
  payload: Record<string, unknown>;
  related_candidate_id: string | null;
  related_application_id: string | null;
  related_interview_id: string | null;
  related_screening_id: string | null;
}

const MODE: Record<string, string> = { online: "Online", onsite: "On-site", phone: "Phone" };
const RESUME_STATUS: Record<string, string> = { review_required: "Received — under review", completed: "Processed", failed: "Could not be processed" };
const SCREENING_STATUS: Record<string, string> = { completed: "Completed", failed: "Failed", pending: "Pending", processing: "In progress" };

function parts(iso: string, tz: string) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return null;
  let zone = tz;
  try {
    new Intl.DateTimeFormat("en-CA", { timeZone: zone });
  } catch {
    zone = "UTC";
  }
  const p = Object.fromEntries(
    new Intl.DateTimeFormat("en-CA", { timeZone: zone, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" })
      .formatToParts(d)
      .map((x) => [x.type, x.value]),
  );
  return { date: `${p.year}-${p.month}-${p.day}`, time: `${p.hour}:${p.minute}` };
}
export const sheetDate = (iso: unknown, tz: string) => (typeof iso === "string" ? (parts(iso, tz)?.date ?? null) : null);
export const sheetDateTime = (iso: unknown, tz: string) => {
  if (typeof iso !== "string") return null;
  const p = parts(iso, tz);
  return p ? `${p.date} ${p.time}` : null;
};
const str = (v: unknown) => (typeof v === "string" && v.trim() ? v.trim() : null);
const num = (v: unknown) => {
  const n = typeof v === "number" ? v : typeof v === "string" && v !== "" ? Number(v) : NaN;
  return Number.isFinite(n) ? Math.round(n * 10) / 10 : null;
};

const STATUS_FOR_EVENT: Partial<Record<EmailEventType, ApplicationStatus>> = {
  application_submitted: "applied",
  application_shortlisted: "shortlisted",
  application_rejected: "rejected",
  candidate_selected: "selected",
  interview_scheduled: "interview_scheduled",
  interview_rescheduled: "interview_scheduled",
};

export async function buildEventRecord(row: OutboxRowForRecord): Promise<EventRecord> {
  const tz = cfg.orgTimezone();
  const p = row.payload;
  const db = getSupabaseAdmin();
  const applicationId = row.related_application_id ?? str(p.application_id);

  // Application → candidate, job, resume, linked screening (one round trip).
  type AppRow = {
    application_id: string;
    candidate_id: string;
    job_id: string;
    applied_at: string;
    status: ApplicationStatus;
    resume: { original_file_name: string } | { original_file_name: string }[] | null;
    screening: { overall_match_score: number | null; status: string } | { overall_match_score: number | null; status: string }[] | null;
  };
  let app: AppRow | null = null;
  if (applicationId) {
    const { data } = await db
      .from("applications")
      .select("application_id, candidate_id, job_id, applied_at, status, resume:candidate_resumes ( original_file_name ), screening:resume_screenings!applications_screening_id_fkey ( overall_match_score, status )")
      .eq("application_id", applicationId)
      .maybeSingle<AppRow>();
    app = data ?? null;
  }
  const one = <T>(v: T | T[] | null): T | null => (Array.isArray(v) ? (v[0] ?? null) : v);

  const candidateId = row.related_candidate_id ?? app?.candidate_id ?? str(p.candidate_id);
  let cand: { candidate_id: string; full_name: string; email: string; phone: string | null } | null = null;
  if (candidateId) {
    const { data } = await db.from("candidates").select("candidate_id, full_name, email, phone").eq("candidate_id", candidateId).maybeSingle();
    cand = data ?? null;
  }

  // Latest screening for this candidate × job (status), unless the event is the screening itself.
  let screeningStatus: string | null = null;
  let aiScore = num(one(app?.screening ?? null)?.overall_match_score);
  if (row.event_type === "screening_completed") {
    screeningStatus = "Completed";
    aiScore = num(p.overall_match_score) ?? aiScore;
  } else if (app) {
    const { data } = await db
      .from("resume_screenings")
      .select("status, overall_match_score")
      .eq("candidate_id", app.candidate_id)
      .eq("job_id", app.job_id)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();
    if (data) {
      screeningStatus = SCREENING_STATUS[data.status] ?? null;
      aiScore = aiScore ?? (data.status === "completed" ? num(data.overall_match_score) : null);
    }
  }

  const eventStatus = STATUS_FOR_EVENT[row.event_type];
  const status = eventStatus ?? app?.status ?? null;
  const decided = row.event_type === "candidate_selected" ? "Selected" : row.event_type === "application_rejected" ? "Rejected" : null;

  let interview: EventRecord["interview"] = null;
  if (row.event_type === "interview_scheduled" || row.event_type === "interview_rescheduled") {
    const itz = str(p.timezone) ?? "UTC";
    const start = parts(String(p.starts_at), itz);
    const end = parts(String(p.ends_at), itz);
    const mode = String(p.interview_type ?? "");
    interview = {
      interview_id: String(p.interview_id),
      round: [p.round_number ? `Round ${p.round_number}` : null, str(p.round_name)].filter(Boolean).join(" · "),
      date: start?.date ?? "",
      time: start ? `${start.time}${end ? `–${end.time}` : ""}` : "",
      timezone: itz,
      mode: MODE[mode] ?? mode,
      location_or_link: mode === "onsite" ? str(p.location) : (str(p.meeting_link) ?? str(p.location)),
      interviewers: Array.isArray(p.interviewers) ? p.interviewers.filter((x): x is string => typeof x === "string").join(", ") : "",
      status: row.event_type === "interview_rescheduled" ? "Rescheduled" : "Scheduled",
    };
  }

  return {
    candidate_id: cand?.candidate_id ?? candidateId ?? null,
    candidate_name: cand?.full_name ?? str(p.candidate_name) ?? "Candidate",
    candidate_email: cand?.email ?? null,
    candidate_phone: cand?.phone ?? null,
    application_id: app?.application_id ?? applicationId ?? null,
    job_title: str(p.job_title),
    department: str(p.department),
    application_date: sheetDate(app?.applied_at ?? p.applied_at, tz),
    resume_file: str(p.resume_file_name) ?? one(app?.resume ?? null)?.original_file_name ?? null,
    resume_status: row.event_type === "resume_processed" ? (RESUME_STATUS[String(p.processing_status)] ?? null) : null,
    ai_score: aiScore,
    screening_status: screeningStatus,
    application_status: status ? STATUS_META[status].label : null,
    final_decision: decided,
    selection_date: row.event_type === "candidate_selected" ? sheetDate(p.status_changed_at ?? new Date().toISOString(), tz) : null,
    interview,
    updated_at: sheetDateTime(new Date().toISOString(), tz) ?? "",
  };
}
