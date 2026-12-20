import { CalendarCheck2, CalendarClock, CalendarPlus, CalendarX2, History, MessageSquareText, PencilLine, Scale } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { Avatar } from "@/components/ui/avatar";
import { ButtonLink } from "@/components/ui/button";
import { Card, CardHeader } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { LocalTime } from "@/components/ui/local-time";
import { HISTORY_ACTION_LABEL, type HistoryAction } from "@/lib/interviews/constants";
import type { ActivityItem, InterviewListItem } from "@/lib/interviews/queries";
import { GroupInterviewBadge, InterviewStatusBadge, InterviewTypeBadge } from "./interview-badges";
import { InterviewWhen } from "./interview-when";

export function UpcomingInterviewsCard({ rows, title = "Upcoming interviews", description = "The next scheduled interviews", action }: { rows: InterviewListItem[]; title?: string; description?: string; action?: ReactNode }) {
  return (
    <Card as="section" aria-label={title} className="flex flex-col">
      <CardHeader title={title} description={description} action={action} />
      {rows.length === 0 ? (
        <EmptyState
          icon={<CalendarClock />}
          title="No upcoming interviews"
          description="Schedule an interview for a shortlisted application and it will appear here."
          action={
            <ButtonLink href="/hr/interviews/new" size="sm">
              <CalendarPlus className="size-4" aria-hidden /> Schedule interview
            </ButtonLink>
          }
          className="py-10"
        />
      ) : (
        <ul className="flex flex-col divide-y divide-line px-5 py-1 sm:px-6">
          {rows.map((r) => (
            <li key={r.interview_id} className="flex items-start gap-3 py-3.5">
              <Avatar name={r.candidate_name} src={r.avatarUrl} size="md" />
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                  <Link href={`/hr/interviews/${r.interview_id}`} className="truncate text-sm font-semibold text-fg hover:text-brand-ink hover:underline">
                    {r.candidate_name}
                  </Link>
                  <InterviewStatusBadge status={r.status} />
                  {r.session_id && <GroupInterviewBadge href={`/hr/interviews/sessions/${r.session_id}`} />}
                </div>
                <p className="truncate text-xs text-fg-muted">
                  {r.job_title} · {r.round_name}
                </p>
                <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-fg-subtle">
                  <InterviewWhen startsAt={r.starts_at} endsAt={r.ends_at} timezone={r.timezone} className="text-fg-muted" />
                  <InterviewTypeBadge type={r.interview_type} />
                  {r.interviewer_names.length > 0 && <span className="truncate">with {r.interviewer_names.join(", ")}</span>}
                </div>
              </div>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

const ACTIVITY_ICON: Record<HistoryAction, ReactNode> = {
  scheduled: <CalendarPlus />,
  updated: <PencilLine />,
  rescheduled: <CalendarClock />,
  cancelled: <CalendarX2 />,
  completed: <CalendarCheck2 />,
  feedback_submitted: <MessageSquareText />,
  feedback_updated: <MessageSquareText />,
  decision_recorded: <Scale />,
};

export function InterviewActivityCard({ rows }: { rows: ActivityItem[] }) {
  return (
    <Card as="section" aria-label="Recent interview activity" className="flex flex-col">
      <CardHeader title="Recent activity" description="Scheduling, feedback and decisions" />
      {rows.length === 0 ? (
        <EmptyState icon={<History />} title="No interview activity yet" description="Every scheduling change, feedback submission and decision is recorded here." className="py-10" />
      ) : (
        <ul className="flex flex-col gap-3.5 px-5 py-4 sm:px-6">
          {rows.map((a) => (
            <li key={a.history_id} className="flex items-start gap-3">
              <span className="mt-0.5 inline-flex size-7 shrink-0 items-center justify-center rounded-lg border border-line bg-subtle text-fg-subtle [&_svg]:size-3.5">{ACTIVITY_ICON[a.action]}</span>
              <div className="min-w-0 flex-1 text-sm">
                <p className="text-fg">
                  <span className="font-semibold">{HISTORY_ACTION_LABEL[a.action]}</span>
                  <span className="text-fg-muted"> · </span>
                  <Link href={`/hr/interviews/${a.interview_id}`} className="text-fg-muted hover:text-brand-ink hover:underline">
                    {a.candidate_name} — {a.round_name}
                  </Link>
                </p>
                <p className="text-xs text-fg-subtle">
                  {a.performed_by_name} · <LocalTime iso={a.created_at} />
                </p>
              </div>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}
