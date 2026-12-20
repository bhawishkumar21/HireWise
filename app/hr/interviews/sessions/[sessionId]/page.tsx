import { Building2, ExternalLink, Lock, MessageSquareText, Users, UsersRound, Video } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense, type ReactNode } from "react";
import { InterviewStatusBadge, InterviewTypeBadge } from "@/components/interviews/interview-badges";
import { InterviewWhen } from "@/components/interviews/interview-when";
import { SessionActions } from "@/components/interviews/session-actions";
import { BackLink } from "@/components/jobs/job-page-parts";
import { Avatar } from "@/components/ui/avatar";
import { Badge, StatusBadge } from "@/components/ui/badge";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { SectionError } from "@/components/ui/section-error";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TBody, TD, TH, THead, TR } from "@/components/ui/table";
import { requireHrPage } from "@/lib/hr-auth";
import { INTERVIEW_TYPE_LABEL } from "@/lib/interviews/constants";
import { getInterviewSessionDetail, type InterviewSessionDetail } from "@/lib/interviews/queries";
import { durationMinutes, formatDuration, formatTimeRange, isPast, ORG_TIMEZONE, zoneAbbr } from "@/lib/interviews/time";

export const metadata: Metadata = { title: "Group interview" };

type Props = PageProps<"/hr/interviews/sessions/[sessionId]">;

export default function GroupInterviewPage({ params }: Props) {
  return (
    <div className="flex flex-col gap-6">
      <BackLink href="/hr/interviews" label="Interviews" />
      <Suspense fallback={<Skeleton className="h-[36rem] rounded-2xl" />}>
        <Detail params={params} />
      </Suspense>
    </div>
  );
}

async function Detail({ params }: { params: Props["params"] }) {
  await connection();
  await requireHrPage();
  const { sessionId } = await params;
  const d = await getInterviewSessionDetail(sessionId).catch((err: unknown) => err as Error);
  if (d instanceof Error) {
    console.error(d);
    return <SectionError title="This group interview could not be loaded" error={d} />;
  }
  if (!d) notFound();
  const s = d.session;

  return (
    <>
      <Card as="section" aria-label="Overview" className="p-5 sm:p-6">
        <div className="flex flex-col gap-5 md:flex-row md:items-center">
          <div className="flex min-w-0 flex-1 items-center gap-4">
            <span className="inline-flex size-14 shrink-0 items-center justify-center rounded-2xl bg-brand-soft text-brand-ink">
              <UsersRound className="size-6" aria-hidden />
            </span>
            <div className="min-w-0">
              <p className="eyebrow">Group interview · {s.round_name}</p>
              <h1 className="truncate text-2xl font-bold tracking-tight text-fg">
                <Link href={`/hr/jobs/${s.job_id}`} className="hover:text-brand-ink hover:underline">
                  {s.job_title}
                </Link>
              </h1>
              <p className="truncate text-sm text-fg-muted">
                {s.participant_count} candidate{s.participant_count === 1 ? "" : "s"} · {s.department}
              </p>
            </div>
          </div>
          <dl className="grid grid-cols-2 gap-x-6 gap-y-3 text-sm sm:grid-cols-3 md:flex md:flex-wrap md:justify-end">
            <Fact label="Session" value={<InterviewStatusBadge status={s.status} size="md" />} />
            <Fact label="When" value={<InterviewWhen startsAt={s.starts_at} endsAt={s.ends_at} timezone={s.timezone} layout="stacked" />} />
            <Fact label="Type" value={<InterviewTypeBadge type={s.interview_type} />} />
          </dl>
        </div>
      </Card>

      <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_23rem]">
        <div className="flex min-w-0 flex-col gap-6">
          <Participants d={d} />
          <Information d={d} />
        </div>
        <aside className="flex min-w-0 flex-col gap-6 xl:sticky xl:top-20">
          <Card as="section" aria-labelledby="actions-title">
            <CardHeader title={<span id="actions-title">Actions</span>} description="Apply to every candidate still scheduled." />
            <CardBody>
              <SessionActions sessionId={s.session_id} scheduledCount={s.scheduled_count} started={isPast(s.starts_at)} title={`${s.round_name} · ${s.job_title}`} />
            </CardBody>
          </Card>
          <Card as="section" aria-labelledby="panel-title">
            <CardHeader title={<span id="panel-title">Interviewers</span>} description={`${d.interviewers.length} on the panel`} />
            <CardBody>
              {d.interviewers.length === 0 ? (
                <p className="text-sm text-fg-subtle">No interviewers assigned.</p>
              ) : (
                <ul className="flex flex-col gap-3">
                  {d.interviewers.map((i) => (
                    <li key={i.interviewer_id} className="flex items-start gap-3">
                      <Avatar name={i.full_name} size="sm" />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-semibold text-fg">{i.full_name}</p>
                        <p className="truncate text-xs text-fg-subtle">{[i.designation, i.department].filter(Boolean).join(" · ") || i.email}</p>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </CardBody>
          </Card>
        </aside>
      </div>
    </>
  );
}

function Participants({ d }: { d: InterviewSessionDetail }) {
  const s = d.session;
  return (
    <Card as="section" aria-labelledby="participants-title" className="overflow-hidden">
      <CardHeader
        title={
          <span id="participants-title" className="inline-flex items-center gap-2">
            <Users className="size-4 text-fg-subtle" aria-hidden /> Candidates
          </span>
        }
        description="Each candidate has their own interview record: open it for their feedback, decision, history, or to cancel only their place in the session."
        action={
          <span className="flex flex-wrap gap-1.5">
            <Badge tone="info">{s.scheduled_count} scheduled</Badge>
            {s.completed_count > 0 && <Badge tone="success">{s.completed_count} completed</Badge>}
            {s.cancelled_count > 0 && <Badge>{s.cancelled_count} cancelled</Badge>}
          </span>
        }
      />
      <Table caption="Candidates in this group interview">
        <THead>
          <tr>
            <TH>Candidate</TH>
            <TH>Application</TH>
            <TH>Interview</TH>
            <TH>Feedback</TH>
          </tr>
        </THead>
        <TBody>
          {d.participants.map((p) => (
            <TR key={p.interview_id}>
              <TD>
                <div className="flex min-w-48 items-center gap-3">
                  <Avatar name={p.candidate_name} src={p.avatarUrl} size="sm" />
                  <div className="min-w-0">
                    <Link href={`/hr/interviews/${p.interview_id}`} className="block truncate font-semibold text-fg hover:text-brand-ink hover:underline">
                      {p.candidate_name}
                    </Link>
                    <p className="truncate text-xs text-fg-subtle">
                      Round {p.round_number} · {p.candidate_email}
                    </p>
                  </div>
                </div>
              </TD>
              <TD>
                <StatusBadge status={p.application_status} />
              </TD>
              <TD>
                <InterviewStatusBadge status={p.status} />
              </TD>
              <TD className="whitespace-nowrap">
                <span className="inline-flex items-center gap-1.5 tabular-nums">
                  <MessageSquareText className="size-3.5 text-fg-subtle" aria-hidden />
                  {p.feedback_count}/{p.assigned_count}
                </span>
              </TD>
            </TR>
          ))}
        </TBody>
      </Table>
    </Card>
  );
}

function Information({ d }: { d: InterviewSessionDetail }) {
  const s = d.session;
  const orgDiffers = zoneAbbr(s.starts_at, s.timezone) !== zoneAbbr(s.starts_at, ORG_TIMEZONE);
  return (
    <Card as="section" aria-labelledby="info-title">
      <CardHeader title={<span id="info-title">Session details</span>} description="Shared by every candidate in the group." />
      <CardBody className="flex flex-col gap-5">
        <dl className="grid gap-x-6 gap-y-4 text-sm sm:grid-cols-2">
          <Info label="Date & time">
            <InterviewWhen startsAt={s.starts_at} endsAt={s.ends_at} timezone={s.timezone} layout="stacked" />
            {orgDiffers && <span className="block text-xs text-fg-subtle">{formatTimeRange(s.starts_at, s.ends_at, ORG_TIMEZONE)} (calendar zone)</span>}
          </Info>
          <Info label="Duration & time zone">
            {formatDuration(durationMinutes(s.starts_at, s.ends_at))} · {s.timezone.replace(/_/g, " ")}
          </Info>
          <Info label="Interview type">
            <span className="inline-flex items-center gap-1.5">
              {s.interview_type === "onsite" ? <Building2 className="size-4 text-fg-subtle" aria-hidden /> : <Video className="size-4 text-fg-subtle" aria-hidden />}
              {INTERVIEW_TYPE_LABEL[s.interview_type]}
            </span>
          </Info>
          <Info label={s.interview_type === "onsite" ? "Location" : "Shared meeting link"}>
            {s.interview_type === "onsite" ? (
              (s.location ?? <span className="text-fg-subtle">Not set</span>)
            ) : s.meeting_link ? (
              <a href={s.meeting_link} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 break-all text-brand-ink hover:underline">
                {s.meeting_link} <ExternalLink className="size-3.5 shrink-0" aria-hidden />
              </a>
            ) : (
              <span className="text-fg-subtle">Not set</span>
            )}
          </Info>
        </dl>
        <div className="flex flex-col gap-1.5">
          <h3 className="text-[0.8125rem] font-semibold text-fg">
            Instructions <span className="font-normal text-fg-subtle">· shared with the candidates and interviewers</span>
          </h3>
          {s.instructions ? <p className="text-sm whitespace-pre-line text-fg-muted">{s.instructions}</p> : <p className="text-sm text-fg-subtle">No instructions.</p>}
        </div>
        <div className="flex flex-col gap-1.5">
          <h3 className="inline-flex items-center gap-1.5 text-[0.8125rem] font-semibold text-fg">
            <Lock className="size-3.5 text-fg-subtle" aria-hidden /> HR notes <span className="font-normal text-fg-subtle">· HR only</span>
          </h3>
          {s.hr_notes ? <p className="rounded-lg bg-subtle/70 px-3 py-2 text-sm whitespace-pre-line text-fg-muted">{s.hr_notes}</p> : <p className="text-sm text-fg-subtle">No internal notes.</p>}
        </div>
      </CardBody>
    </Card>
  );
}

function Fact({ label, value }: { label: string; value: ReactNode }) {
  return (
    <div className="min-w-0">
      <dt className="text-xs text-fg-subtle">{label}</dt>
      <dd className="mt-0.5 font-medium text-fg">{value}</dd>
    </div>
  );
}

function Info({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="min-w-0">
      <dt className="text-xs font-semibold text-fg-subtle">{label}</dt>
      <dd className="mt-1 text-fg">{children}</dd>
    </div>
  );
}
