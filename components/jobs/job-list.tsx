import { BriefcaseBusiness } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Card, CardHeader } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { Table, TBody, TD, TH, THead, TR } from "@/components/ui/table";
import { formatDateUTC } from "@/lib/format";
import type { JobPosting } from "@/lib/types";

export function JobList({ jobs }: { jobs: JobPosting[] }) {
  const open = jobs.filter((j) => j.status === "open").length;

  return (
    <Card as="section" aria-labelledby="jobs-title" className="overflow-hidden">
      <CardHeader
        title={<span id="jobs-title">Posted jobs</span>}
        description={`${jobs.length} total · ${open} open`}
        className="pb-4"
      />
      {jobs.length === 0 ? (
        <EmptyState
          icon={<BriefcaseBusiness />}
          title="No jobs yet"
          description="Create your first posting below — it appears on the candidate portal as soon as it's published."
          className="border-t border-line"
        />
      ) : (
        <Table caption="Posted jobs">
          <THead>
            <tr>
              <TH>Role</TH>
              <TH>Type</TH>
              <TH className="text-right">Pass ≥</TH>
              <TH>Weighted skills</TH>
              <TH>Status</TH>
            </tr>
          </THead>
          <TBody>
            {jobs.map((job) => (
              <TR key={job.job_id}>
                <TD className="min-w-[14rem]">
                  <p className="font-semibold text-fg">{job.title}</p>
                  <p className="text-xs text-fg-subtle">
                    {job.department?.name ?? "—"} · {job.location} · Posted {formatDateUTC(job.created_at)}
                  </p>
                </TD>
                <TD className="whitespace-nowrap">{job.employment_type}</TD>
                <TD className="text-right font-semibold text-fg tabular-nums">{job.min_passing_score}%</TD>
                <TD className="min-w-[16rem]">
                  <ul className="flex flex-wrap gap-1">
                    {job.skills.map((s) => (
                      <li
                        key={s.skill_id}
                        className="inline-flex items-center gap-1 rounded-md border border-line bg-surface px-1.5 py-0.5 text-xs text-fg-muted"
                        title={s.is_mandatory ? "Must-have skill" : undefined}
                      >
                        {s.is_mandatory && <span className="size-1.5 rounded-full bg-brand" aria-label="must-have" />}
                        {s.skill_name}
                        <span className="font-semibold text-fg tabular-nums">{s.weightage}%</span>
                      </li>
                    ))}
                  </ul>
                </TD>
                <TD>
                  {job.status === "open" ? (
                    <Badge tone="success" dot="var(--success)">
                      Open
                    </Badge>
                  ) : (
                    <Badge tone="neutral">Closed</Badge>
                  )}
                </TD>
              </TR>
            ))}
          </TBody>
        </Table>
      )}
    </Card>
  );
}
