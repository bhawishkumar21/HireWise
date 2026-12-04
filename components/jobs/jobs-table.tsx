import { Eye, Pencil } from "lucide-react";
import Link from "next/link";
import { Table, TBody, TD, TH, THead, TR } from "@/components/ui/table";
import { formatDateUTC } from "@/lib/format";
import { formatExperience, WORKPLACE_LABEL } from "@/lib/labels";
import type { JobListItem } from "@/lib/types";
import { JobStatusBadge } from "./job-status-badge";

interface JobsTableProps {
  jobs: JobListItem[];
  /** Compact variant for the dashboard (fewer columns). */
  compact?: boolean;
  caption: string;
}

export function JobsTable({ jobs, compact = false, caption }: JobsTableProps) {
  return (
    <Table caption={caption}>
      <THead>
        <tr>
          <TH>Job</TH>
          <TH>Type</TH>
          {!compact && <TH>Experience</TH>}
          <TH className="text-right">Applicants</TH>
          {!compact && <TH>Deadline</TH>}
          <TH>Status</TH>
          <TH>Created</TH>
          <TH className="text-right">
            <span className="sr-only">Actions</span>
          </TH>
        </tr>
      </THead>
      <TBody>
        {jobs.map((job) => (
          <TR key={job.job_id}>
            <TD className="min-w-[14rem]">
              <Link href={`/hr/jobs/${job.job_id}`} className="font-semibold text-fg hover:text-brand-ink hover:underline">
                {job.title}
              </Link>
              <p className="text-xs text-fg-subtle">
                {job.department_name} · {job.location}
              </p>
            </TD>
            <TD className="whitespace-nowrap">
              {job.employment_type}
              <p className="text-xs text-fg-subtle">{WORKPLACE_LABEL[job.workplace_type]}</p>
            </TD>
            {!compact && <TD className="whitespace-nowrap">{formatExperience(job.minimum_experience, job.maximum_experience)}</TD>}
            <TD className="text-right font-semibold text-fg tabular-nums">
              {job.application_count > 0 ? (
                <Link href={`/hr/candidates?job=${job.job_id}`} className="text-brand-ink hover:underline" title="View applicants">
                  {job.application_count}
                  <span className="sr-only"> applicants for {job.title} — view</span>
                </Link>
              ) : (
                <span className="text-fg-subtle">0</span>
              )}
            </TD>
            {!compact && (
              <TD className="whitespace-nowrap">
                {job.application_deadline ? formatDateUTC(job.application_deadline) : <span className="text-fg-subtle">None</span>}
              </TD>
            )}
            <TD>
              <JobStatusBadge status={job.status} />
            </TD>
            <TD className="whitespace-nowrap">{formatDateUTC(job.created_at)}</TD>
            <TD className="text-right">
              <div className="flex justify-end gap-1">
                <Link
                  href={`/hr/jobs/${job.job_id}`}
                  className="inline-flex size-8 items-center justify-center rounded-md text-fg-subtle transition-colors hover:bg-subtle hover:text-fg"
                  aria-label={`View ${job.title}`}
                  title="View"
                >
                  <Eye className="size-4" aria-hidden />
                </Link>
                {job.status !== "archived" && (
                  <Link
                    href={`/hr/jobs/${job.job_id}/edit`}
                    className="inline-flex size-8 items-center justify-center rounded-md text-fg-subtle transition-colors hover:bg-subtle hover:text-fg"
                    aria-label={`Edit ${job.title}`}
                    title="Edit"
                  >
                    <Pencil className="size-4" aria-hidden />
                  </Link>
                )}
              </div>
            </TD>
          </TR>
        ))}
      </TBody>
    </Table>
  );
}
