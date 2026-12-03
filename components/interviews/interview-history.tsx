import { LocalTime } from "@/components/ui/local-time";
import { DECISION_META, HISTORY_ACTION_LABEL, INTERVIEW_TYPE_LABEL, RECOMMENDATION_META, type InterviewDecision, type Recommendation, type StoredInterviewType } from "@/lib/interviews/constants";
import type { InterviewHistoryEntry } from "@/lib/interviews/queries";
import { formatDateIn, formatTimeRange } from "@/lib/interviews/time";
import { STATUS_META } from "@/lib/format";
import type { ApplicationStatus } from "@/lib/types";

type Snapshot = {
  round_name?: string;
  interview_type?: StoredInterviewType;
  starts_at?: string;
  ends_at?: string;
  timezone?: string;
  meeting_link?: string | null;
  location?: string | null;
  interviewers?: { full_name: string }[];
  decision?: InterviewDecision;
  application_status?: ApplicationStatus;
  recommendation?: Recommendation;
  overall_rating?: number;
};

const when = (s: Snapshot) => (s.starts_at && s.ends_at ? `${formatDateIn(s.starts_at, s.timezone ?? "UTC")}, ${formatTimeRange(s.starts_at, s.ends_at, s.timezone ?? "UTC")}` : null);
const panel = (s: Snapshot) => (s.interviewers ?? []).map((i) => i.full_name).join(", ");
const place = (s: Snapshot) => (s.interview_type === "onsite" ? s.location : s.meeting_link) ?? "";

/** What changed between two snapshots, as short "field: before → after" lines. */
function changes(prev: Snapshot, next: Snapshot): string[] {
  const out: string[] = [];
  if (when(prev) !== when(next)) out.push(`Time: ${when(prev) ?? "—"} → ${when(next) ?? "—"}`);
  if (prev.interview_type !== next.interview_type && next.interview_type) out.push(`Type: ${INTERVIEW_TYPE_LABEL[prev.interview_type ?? "online"]} → ${INTERVIEW_TYPE_LABEL[next.interview_type]}`);
  if (place(prev) !== place(next)) out.push(`${next.interview_type === "onsite" ? "Location" : "Meeting link"}: ${place(prev) || "—"} → ${place(next) || "—"}`);
  if (panel(prev) !== panel(next)) out.push(`Interviewers: ${panel(prev) || "—"} → ${panel(next) || "—"}`);
  if (prev.round_name !== next.round_name && next.round_name) out.push(`Round: ${prev.round_name} → ${next.round_name}`);
  return out;
}

/** Permanent audit trail of one interview, newest first (HR only). */
export function InterviewHistory({ history }: { history: InterviewHistoryEntry[] }) {
  if (history.length === 0) return <p className="text-sm text-fg-subtle">No history recorded.</p>;
  return (
    <ol className="relative ml-1.5 flex flex-col gap-4 border-l border-line pl-5">
      {[...history].reverse().map((h) => {
        const prev = (h.previous_values ?? {}) as Snapshot;
        const next = (h.updated_values ?? {}) as Snapshot;
        const lines =
          h.action === "rescheduled" || h.action === "updated"
            ? changes(prev, next)
            : h.action === "scheduled"
              ? [when(next), panel(next) && `With ${panel(next)}`].filter((x): x is string => Boolean(x))
              : h.action === "decision_recorded" && next.decision
                ? [`${DECISION_META[next.decision].label}${next.application_status ? ` · stage: ${STATUS_META[next.application_status].label}` : ""}`]
                : (h.action === "feedback_submitted" || h.action === "feedback_updated") && next.recommendation
                  ? [`${RECOMMENDATION_META[next.recommendation].label} · overall ${next.overall_rating}/5`]
                  : [];
        return (
          <li key={h.history_id} className="relative">
            <span className="absolute top-1 -left-[1.6rem] size-3 rounded-full border-2 border-surface bg-brand" aria-hidden />
            <p className="text-sm font-semibold text-fg">{HISTORY_ACTION_LABEL[h.action]}</p>
            <p className="text-xs text-fg-subtle">
              {h.performed_by_name} · <LocalTime iso={h.created_at} />
            </p>
            {lines.length > 0 && (
              <ul className="mt-1 flex flex-col gap-0.5 text-xs text-fg-muted">
                {lines.map((l, i) => (
                  <li key={i} className="break-words">
                    {l}
                  </li>
                ))}
              </ul>
            )}
            {h.reason && <p className="mt-1 rounded-lg bg-subtle/70 px-2.5 py-1.5 text-sm whitespace-pre-line text-fg-muted">{h.reason}</p>}
          </li>
        );
      })}
    </ol>
  );
}
