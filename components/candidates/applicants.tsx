import { Eye, FileCheck2, FileX2 } from "lucide-react";
import Link from "next/link";
import { Avatar } from "@/components/ui/avatar";
import { StatusBadge } from "@/components/ui/badge";
import { Table, TBody, TD, TH, THead, TR } from "@/components/ui/table";
import { formatDateUTC } from "@/lib/format";
import type { ApplicantRow } from "@/lib/queries/hr-overview";

/** One row per application. "View details" opens the candidate's page. */
export function ApplicantsTable({ rows, caption = "Applicants", showJob = true }: { rows: ApplicantRow[]; caption?: string; showJob?: boolean }) {
  return (
    <Table caption={caption}>
      <THead>
        <tr>
          <TH>Candidate</TH>
          {showJob && <TH>Applied job</TH>}
          <TH>Applied on</TH>
          <TH>Status</TH>
          <TH className="text-right">AI score</TH>
          <TH>CV</TH>
          <TH className="text-right">
            <span className="sr-only">Actions</span>
          </TH>
        </tr>
      </THead>
      <TBody>
        {rows.map((a) => (
          <TR key={a.application_id}>
            <TD className="min-w-[13rem]">
              <div className="flex items-center gap-3">
                <Avatar name={a.candidate_name} size="sm" />
                <div className="min-w-0">
                  <Link href={`/hr/candidates/${a.candidate_id}`} className="block truncate font-semibold text-fg hover:text-brand-ink hover:underline">
                    {a.candidate_name}
                  </Link>
                  <p className="truncate text-xs text-fg-subtle">{a.candidate_email}</p>
                </div>
              </div>
            </TD>
            {showJob && (
              <TD className="min-w-[11rem]">
                <p className="text-fg">{a.job_title}</p>
                <p className="text-xs text-fg-subtle">{a.department}</p>
              </TD>
            )}
            <TD className="whitespace-nowrap">{formatDateUTC(a.applied_at)}</TD>
            <TD>
              <StatusBadge status={a.status} />
            </TD>
            <TD className="text-right whitespace-nowrap">
              {a.overall_match_score === null ? (
                <span className="text-xs text-fg-subtle">Not screened</span>
              ) : (
                <span className="font-semibold text-fg tabular-nums">{Math.round(a.overall_match_score)}%</span>
              )}
            </TD>
            <TD className="whitespace-nowrap">
              {a.has_resume ? (
                <span className="inline-flex items-center gap-1.5 text-xs font-medium text-success-ink">
                  <FileCheck2 className="size-4" aria-hidden /> Attached
                </span>
              ) : (
                <span className="inline-flex items-center gap-1.5 text-xs text-fg-subtle">
                  <FileX2 className="size-4" aria-hidden /> None
                </span>
              )}
            </TD>
            <TD className="text-right">
              <Link
                href={`/hr/candidates/${a.candidate_id}`}
                className="inline-flex h-8 items-center gap-1.5 rounded-md px-2.5 text-[0.8125rem] font-semibold whitespace-nowrap text-brand-ink transition-colors hover:bg-subtle"
              >
                <Eye className="size-4" aria-hidden /> View details
              </Link>
            </TD>
          </TR>
        ))}
      </TBody>
    </Table>
  );
}
