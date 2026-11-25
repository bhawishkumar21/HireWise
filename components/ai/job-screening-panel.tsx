import { Eye, Users } from "lucide-react";
import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { Card, CardHeader } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { Table, TBody, TD, TH, THead, TR } from "@/components/ui/table";
import type { RosterRow } from "@/lib/ai/queries";
import { AiAdvisoryNote, RecommendationBadge } from "./ai-badges";
import { AiConfigAlert } from "./ai-config-alert";
import { RunScreeningButton, RunScreeningForm } from "./run-screening";

interface Props {
  jobId: string;
  roster: RosterRow[];
  candidates: { candidate_id: string; full_name: string; email: string }[];
  aiConfigured: boolean;
}

/** On a job page: applicants + previously screened candidates, with screening actions. */
export function JobScreeningPanel({ jobId, roster, candidates, aiConfigured }: Props) {
  return (
    <Card as="section" aria-labelledby="job-screening-title" className="overflow-hidden">
      <CardHeader
        title={<span id="job-screening-title">Candidates &amp; AI screening</span>}
        description="Applicants for this job and anyone already screened against it. Screening uses the job's current weights."
        className="pb-4"
      />
      <div className="flex flex-col gap-3 px-5 pb-4 sm:px-6">
        {!aiConfigured && <AiConfigAlert />}
        <RunScreeningForm jobs={[]} candidates={candidates} fixedJobId={jobId} aiConfigured={aiConfigured} />
        <AiAdvisoryNote />
      </div>
      {roster.length === 0 ? (
        <EmptyState icon={<Users />} title="No applicants or screenings yet" description="Choose a candidate above to screen them against this job." className="border-t border-line" />
      ) : (
        <Table caption="Candidates for this job">
          <THead>
            <tr>
              <TH>Candidate</TH>
              <TH>Source</TH>
              <TH className="text-right">Latest score</TH>
              <TH>Recommendation</TH>
              <TH className="text-right">
                <span className="sr-only">Actions</span>
              </TH>
            </tr>
          </THead>
          <TBody>
            {roster.map((r) => (
              <TR key={r.candidate_id}>
                <TD className="min-w-[12rem]">
                  <Link href={`/hr/candidates/${r.candidate_id}`} className="font-semibold text-fg hover:text-brand-ink hover:underline">
                    {r.full_name}
                  </Link>
                  {r.email && <p className="text-xs text-fg-subtle">{r.email}</p>}
                </TD>
                <TD>
                  <Badge tone={r.source === "applicant" ? "brand" : "neutral"}>{r.source === "applicant" ? "Applicant" : "Screened"}</Badge>
                </TD>
                <TD className="text-right font-bold text-fg tabular-nums">{r.latest?.overall_match_score ?? "—"}</TD>
                <TD>{r.latest ? <RecommendationBadge value={r.latest.recommendation} /> : <span className="text-xs text-fg-subtle">Not screened</span>}</TD>
                <TD className="text-right">
                  <div className="flex justify-end gap-1">
                    {r.latest && (
                      <Link href={`/hr/screening/${r.latest.screening_id}`} className="inline-flex h-8 items-center gap-1.5 rounded-md px-2.5 text-[0.8125rem] font-semibold text-fg-muted hover:bg-subtle hover:text-fg">
                        <Eye className="size-4" aria-hidden /> Result
                      </Link>
                    )}
                    {r.has_resume ? (
                      <RunScreeningButton candidateId={r.candidate_id} jobId={jobId} aiConfigured={aiConfigured} label={r.latest ? "Re-screen" : "Screen"} variant="secondary" />
                    ) : (
                      <span className="self-center text-xs text-fg-subtle" title="Upload a resume on the candidate's profile first">
                        No profile resume
                      </span>
                    )}
                  </div>
                </TD>
              </TR>
            ))}
          </TBody>
        </Table>
      )}
    </Card>
  );
}
