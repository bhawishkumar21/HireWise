import { Eye } from "lucide-react";
import Link from "next/link";
import { RecommendationBadge } from "@/components/ai/ai-badges";
import { Avatar } from "@/components/ui/avatar";
import { LocalTime } from "@/components/ui/local-time";
import { Table, TBody, TD, TH, THead, TR } from "@/components/ui/table";
import type { PipelineCard } from "@/lib/applications/queries";
import { MatchScore } from "./application-card";
import { StatusControl } from "./stage-select";

/** Table view of the pipeline; the stage column doubles as the status selector. */
export function PipelineTable({ rows }: { rows: PipelineCard[] }) {
  return (
    <Table caption="Applications in the pipeline">
      <THead>
        <tr>
          <TH>Candidate</TH>
          <TH>Job</TH>
          <TH>Stage</TH>
          <TH className="text-right">AI score</TH>
          <TH>Recommendation</TH>
          <TH>Assigned</TH>
          <TH>Applied</TH>
          <TH className="text-right">
            <span className="sr-only">Actions</span>
          </TH>
        </tr>
      </THead>
      <TBody>
        {rows.map((r) => (
          <TR key={r.application_id}>
            <TD className="min-w-[13rem]">
              <div className="flex items-center gap-2.5">
                <Avatar name={r.candidate_name} src={r.avatarUrl} size="sm" />
                <div className="min-w-0">
                  <Link href={`/hr/applications/${r.application_id}`} className="block truncate font-semibold text-fg hover:text-brand-ink hover:underline">
                    {r.candidate_name}
                  </Link>
                  <p className="truncate text-xs text-fg-subtle">{r.candidate_email}</p>
                </div>
              </div>
            </TD>
            <TD className="min-w-[10rem]">
              <Link href={`/hr/jobs/${r.job_id}`} className="hover:text-brand-ink hover:underline">
                {r.job_title}
              </Link>
              <p className="text-xs text-fg-subtle">{r.department}</p>
            </TD>
            <TD className="min-w-[12rem]">
              <StatusControl target={{ application_id: r.application_id, candidate_name: r.candidate_name, status: r.status }} />
            </TD>
            <TD className="text-right">
              <MatchScore score={r.overall_match_score} />
            </TD>
            <TD>
              <RecommendationBadge value={r.recommendation} />
            </TD>
            <TD className="whitespace-nowrap text-fg-muted">{r.assigned_name ?? <span className="text-fg-subtle">Unassigned</span>}</TD>
            <TD className="whitespace-nowrap">
              <LocalTime iso={r.applied_at} />
            </TD>
            <TD className="text-right">
              <Link
                href={`/hr/applications/${r.application_id}`}
                className="inline-flex h-8 items-center gap-1.5 rounded-md px-2.5 text-[0.8125rem] font-semibold text-fg-muted transition-colors hover:bg-subtle hover:text-fg"
              >
                <Eye className="size-4" aria-hidden /> Open
              </Link>
            </TD>
          </TR>
        ))}
      </TBody>
    </Table>
  );
}
