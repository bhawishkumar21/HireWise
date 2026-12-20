import { MessageSquareText } from "lucide-react";
import Link from "next/link";
import { Avatar } from "@/components/ui/avatar";
import { Table, TBody, TD, TH, THead, TR } from "@/components/ui/table";
import type { InterviewListItem } from "@/lib/interviews/queries";
import { GroupInterviewBadge, InterviewStatusBadge, InterviewTypeBadge } from "./interview-badges";
import { InterviewWhen } from "./interview-when";

export function InterviewersCell({ names }: { names: string[] }) {
  if (names.length === 0) return <span className="text-fg-subtle">None</span>;
  const shown = names.slice(0, 2).join(", ");
  return (
    <span title={names.join(", ")}>
      {shown}
      {names.length > 2 && <span className="text-fg-subtle"> +{names.length - 2}</span>}
    </span>
  );
}

/** All interviews (HR). Each row opens the interview details page. */
export function InterviewsTable({ rows }: { rows: InterviewListItem[] }) {
  return (
    <Table caption="Interviews">
      <THead>
        <tr>
          <TH>Candidate</TH>
          <TH>Round</TH>
          <TH>Date &amp; time</TH>
          <TH>Type</TH>
          <TH>Interviewers</TH>
          <TH>Feedback</TH>
          <TH>Status</TH>
        </tr>
      </THead>
      <TBody>
        {rows.map((r) => (
          <TR key={r.interview_id}>
            <TD>
              <div className="flex min-w-48 items-center gap-3">
                <Avatar name={r.candidate_name} src={r.avatarUrl} size="sm" />
                <div className="min-w-0">
                  <Link href={`/hr/interviews/${r.interview_id}`} className="block truncate font-semibold text-fg hover:text-brand-ink hover:underline">
                    {r.candidate_name}
                  </Link>
                  <p className="flex min-w-0 items-center gap-1.5 text-xs text-fg-subtle">
                    <span className="truncate">{r.job_title}</span>
                    {r.session_id && <GroupInterviewBadge href={`/hr/interviews/sessions/${r.session_id}`} />}
                  </p>
                </div>
              </div>
            </TD>
            <TD className="whitespace-nowrap">
              <span className="text-fg">{r.round_name}</span>
              <span className="block text-xs text-fg-subtle">Round {r.round_number}</span>
            </TD>
            <TD>
              <InterviewWhen startsAt={r.starts_at} endsAt={r.ends_at} timezone={r.timezone} layout="stacked" />
            </TD>
            <TD>
              <InterviewTypeBadge type={r.interview_type} />
            </TD>
            <TD className="max-w-52 truncate">
              <InterviewersCell names={r.interviewer_names} />
            </TD>
            <TD className="whitespace-nowrap">
              <span className="inline-flex items-center gap-1.5 tabular-nums">
                <MessageSquareText className="size-3.5 text-fg-subtle" aria-hidden />
                {r.feedback_count}/{r.assigned_count}
              </span>
            </TD>
            <TD>
              <InterviewStatusBadge status={r.status} />
            </TD>
          </TR>
        ))}
      </TBody>
    </Table>
  );
}
