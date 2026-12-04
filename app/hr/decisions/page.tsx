import { CircleCheck, CircleX, Hourglass, type LucideIcon } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { Avatar } from "@/components/ui/avatar";
import { Card, CardHeader } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/page-header";
import { SectionError } from "@/components/ui/section-error";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TBody, TD, TH, THead, TR } from "@/components/ui/table";
import { cn } from "@/lib/cn";
import { formatDateUTC } from "@/lib/format";
import { requireHrPage } from "@/lib/hr-auth";
import { listDecisionGroups, type ApplicantRow } from "@/lib/queries/hr-overview";

export const metadata: Metadata = { title: "Hiring decisions" };

export default function DecisionsPage() {
  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Hiring Decisions"
        description="Candidates who finished their interviews, and the final decisions you've made. Open an application to select or reject a candidate — they're emailed automatically."
      />
      <Suspense
        fallback={
          <div className="flex flex-col gap-6" aria-hidden>
            <Skeleton className="h-56 rounded-2xl" />
            <Skeleton className="h-56 rounded-2xl" />
          </div>
        }
      >
        <Groups />
      </Suspense>
    </div>
  );
}

async function Groups() {
  await connection();
  await requireHrPage();
  const g = await listDecisionGroups().catch((err: unknown) => err as Error);
  if (g instanceof Error) {
    console.error(g);
    return <SectionError title="Hiring decisions could not be loaded" error={g} />;
  }
  return (
    <>
      <Group
        id="awaiting"
        icon={Hourglass}
        tone="warning"
        title="Awaiting a final decision"
        description="Interviews are completed. Review each candidate and select or reject them."
        empty="No one is waiting for a decision."
        rows={g.awaiting}
        action="Make decision"
      />
      <Group id="selected" icon={CircleCheck} tone="success" title="Selected" description="Candidates you've decided to hire." empty="No candidates selected yet." rows={g.selected} action="View" />
      <Group id="rejected" icon={CircleX} tone="danger" title="Rejected" description="Candidates who were not selected." empty="No rejected candidates." rows={g.rejected} action="View" />
    </>
  );
}

const TONE = {
  warning: "border-warning/30 bg-warning-soft text-warning-ink",
  success: "border-success/25 bg-success-soft text-success-ink",
  danger: "border-danger/25 bg-danger-soft text-danger-ink",
};

function Group({
  id,
  icon: Icon,
  tone,
  title,
  description,
  empty,
  rows,
  action,
}: {
  id: string;
  icon: LucideIcon;
  tone: keyof typeof TONE;
  title: string;
  description: string;
  empty: string;
  rows: ApplicantRow[];
  action: string;
}) {
  return (
    <Card as="section" id={id} aria-labelledby={`${id}-title`} className="overflow-hidden">
      <CardHeader
        title={
          <span id={`${id}-title`} className="flex items-center gap-2.5">
            <span className={cn("inline-flex size-8 items-center justify-center rounded-lg border", TONE[tone])}>
              <Icon className="size-4" aria-hidden />
            </span>
            {title}
            <span className="text-sm font-semibold text-fg-subtle tabular-nums">({rows.length})</span>
          </span>
        }
        description={description}
      />
      {rows.length === 0 ? (
        <p className="px-5 pt-2 pb-5 text-sm text-fg-muted sm:px-6">{empty}</p>
      ) : (
        <Table caption={title}>
          <THead>
            <tr>
              <TH>Candidate</TH>
              <TH>Job</TH>
              <TH>Applied on</TH>
              <TH className="text-right">AI score</TH>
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
                <TD className="min-w-[11rem]">
                  <p className="text-fg">{a.job_title}</p>
                  <p className="text-xs text-fg-subtle">{a.department}</p>
                </TD>
                <TD className="whitespace-nowrap">{formatDateUTC(a.applied_at)}</TD>
                <TD className="text-right tabular-nums">{a.overall_match_score === null ? <span className="text-xs text-fg-subtle">Not screened</span> : `${Math.round(a.overall_match_score)}%`}</TD>
                <TD className="text-right">
                  <Link href={`/hr/applications/${a.application_id}`} className="text-[0.8125rem] font-semibold whitespace-nowrap text-brand-ink hover:underline">
                    {action}
                  </Link>
                </TD>
              </TR>
            ))}
          </TBody>
        </Table>
      )}
    </Card>
  );
}
