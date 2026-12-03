import { CalendarClock, CalendarPlus } from "lucide-react";
import Link from "next/link";
import { ButtonLink } from "@/components/ui/button";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { LocalTime } from "@/components/ui/local-time";
import { SCHEDULABLE_STATUSES } from "@/lib/interviews/constants";
import type { DecisionRecord, InterviewListItem } from "@/lib/interviews/queries";
import type { ApplicationStatus } from "@/lib/types";
import { DecisionBadge, InterviewStatusBadge, InterviewTypeBadge } from "./interview-badges";
import { InterviewWhen } from "./interview-when";

/** Interview rounds and decisions on the pipeline application page. */
export function ApplicationInterviews({
  applicationId,
  status,
  interviews,
  decisions,
}: {
  applicationId: string;
  status: ApplicationStatus;
  interviews: InterviewListItem[];
  decisions: DecisionRecord[];
}) {
  const canSchedule = (SCHEDULABLE_STATUSES as readonly string[]).includes(status);
  return (
    <Card as="section" aria-labelledby="interviews-title">
      <CardHeader
        title={
          <span id="interviews-title" className="inline-flex items-center gap-2">
            <CalendarClock className="size-4 text-fg-subtle" aria-hidden /> Interviews
          </span>
        }
        description={canSchedule ? "Rounds scheduled for this application." : "Interviews can be scheduled once the application is shortlisted."}
        action={
          canSchedule ? (
            <ButtonLink href={`/hr/interviews/new?application=${applicationId}`} size="sm" variant={interviews.length ? "secondary" : "primary"}>
              <CalendarPlus className="size-4" aria-hidden /> {interviews.length ? "Schedule next round" : "Schedule interview"}
            </ButtonLink>
          ) : undefined
        }
      />
      <CardBody className="flex flex-col gap-4">
        {interviews.length === 0 ? (
          <p className="text-sm text-fg-subtle">No interviews yet.</p>
        ) : (
          <ol className="flex flex-col gap-2">
            {interviews.map((r) => (
              <li key={r.interview_id}>
                <Link href={`/hr/interviews/${r.interview_id}`} className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-xl border border-line px-3.5 py-2.5 text-sm transition-colors hover:bg-subtle">
                  <span className="font-semibold text-fg">
                    {r.round_number}. {r.round_name}
                  </span>
                  <InterviewStatusBadge status={r.status} />
                  <InterviewTypeBadge type={r.interview_type} />
                  <span className="text-xs text-fg-muted sm:ml-auto">
                    <InterviewWhen startsAt={r.starts_at} endsAt={r.ends_at} timezone={r.timezone} />
                  </span>
                  <span className="basis-full text-xs text-fg-subtle">
                    {r.feedback_count}/{r.assigned_count} feedback · {r.interviewer_names.join(", ") || "No interviewers"}
                  </span>
                </Link>
              </li>
            ))}
          </ol>
        )}
        {decisions.length > 0 && (
          <div className="flex flex-col gap-1.5 border-t border-line pt-3">
            <p className="text-xs font-semibold text-fg-subtle">Latest interview decision</p>
            <p className="flex flex-wrap items-center gap-2 text-sm text-fg-muted">
              <DecisionBadge value={decisions[0].decision} /> {decisions[0].decided_by_name} · <LocalTime iso={decisions[0].decided_at} />
            </p>
          </div>
        )}
      </CardBody>
    </Card>
  );
}
