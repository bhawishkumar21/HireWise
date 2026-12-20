import { Building2, ChevronRight, MessageSquareText, Users, UsersRound, Video } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense, type ReactNode } from "react";
import { FeedbackRecommendationBadge, InterviewStatusBadge, InterviewTypeBadge } from "@/components/interviews/interview-badges";
import { InterviewWhen } from "@/components/interviews/interview-when";
import { BackLink } from "@/components/jobs/job-page-parts";
import { Alert } from "@/components/ui/alert";
import { Avatar } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { buttonStyles } from "@/components/ui/button";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { SectionError } from "@/components/ui/section-error";
import { Skeleton } from "@/components/ui/skeleton";
import { listMySessionInterviews, requireInterviewerPage, type AssignedInterview } from "@/lib/interviews/interviewer";
import { durationMinutes, formatDuration, isPast } from "@/lib/interviews/time";

export const metadata: Metadata = { title: "Group interview" };

type Props = PageProps<"/interviewer/sessions/[sessionId]">;

export default function InterviewerSessionPage({ params }: Props) {
  return (
    <div className="flex flex-col gap-6">
      <BackLink href="/interviewer/interviews" label="My interviews" />
      <Suspense fallback={<Skeleton className="h-[32rem] rounded-2xl" />}>
        <Detail params={params} />
      </Suspense>
    </div>
  );
}

/*
 * Access: only participants assigned to the signed-in interviewer
 * (my_assigned_interviews, RLS-bound). No rows = not theirs or doesn't exist:
 * the same 404. No HR notes, AI scores or other interviewers' feedback here.
 */
async function Detail({ params }: { params: Props["params"] }) {
  await connection();
  const { sessionId } = await params;
  const auth = await requireInterviewerPage(`/interviewer/sessions/${sessionId}`);
  if ("error" in auth) return <Alert tone="warning" title="No interviewer access">{auth.error}</Alert>;
  const rows = await listMySessionInterviews(auth.session.client, sessionId).catch((err: unknown) => err as Error);
  if (rows instanceof Error) {
    console.error(rows);
    return <SectionError title="This group interview could not be loaded" error={rows} />;
  }
  if (rows.length === 0) notFound();

  // Shared details come from a candidate who is still scheduled (finished ones keep the details they had).
  const ref = rows.find((r) => r.status === "scheduled") ?? rows[0];
  const sessionStatus = rows.some((r) => r.status === "scheduled") ? "scheduled" : rows.some((r) => r.status === "completed") ? "completed" : "cancelled";
  const submitted = rows.filter((r) => r.feedback_id).length;
  const joinable = sessionStatus === "scheduled" && ref.interview_type !== "onsite" && ref.meeting_link;

  return (
    <>
      <Card as="section" aria-label="Overview" className="p-5 sm:p-6">
        <div className="flex flex-col gap-4 md:flex-row md:items-center">
          <div className="flex min-w-0 flex-1 items-center gap-4">
            <span className="inline-flex size-14 shrink-0 items-center justify-center rounded-2xl bg-brand-soft text-brand-ink">
              <UsersRound className="size-6" aria-hidden />
            </span>
            <div className="min-w-0">
              <p className="eyebrow">Group interview · {ref.round_name}</p>
              <h1 className="truncate text-2xl font-bold tracking-tight text-fg">{ref.job_title}</h1>
              <p className="truncate text-sm text-fg-muted">
                {rows.length} candidate{rows.length === 1 ? "" : "s"} · {ref.department}
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <InterviewStatusBadge status={sessionStatus} size="md" />
            <InterviewTypeBadge type={ref.interview_type} />
          </div>
        </div>
      </Card>

      <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_22rem]">
        <Card as="section" aria-labelledby="cands-title">
          <CardHeader
            title={
              <span id="cands-title" className="inline-flex items-center gap-2">
                <Users className="size-4 text-fg-subtle" aria-hidden /> Candidates
              </span>
            }
            description="Submit separate feedback for every candidate. Open a candidate for their background, resume and feedback form."
            action={sessionStatus !== "cancelled" && isPast(ref.starts_at) ? <Badge tone={submitted === rows.length ? "success" : "warning"}>Feedback {submitted}/{rows.length}</Badge> : undefined}
          />
          <ul className="flex flex-col divide-y divide-line px-5 pb-2 sm:px-6">
            {rows.map((r) => (
              <li key={r.interview_id}>
                <Link href={`/interviewer/interviews/${r.interview_id}`} className="group flex items-center gap-3 py-3.5">
                  <Avatar name={r.candidate_name} size="md" />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold text-fg group-hover:text-brand-ink group-hover:underline">{r.candidate_name}</p>
                    <div className="mt-1 flex flex-wrap items-center gap-1.5">
                      {r.status !== "scheduled" && <InterviewStatusBadge status={r.status} />}
                      <FeedbackState r={r} />
                    </div>
                  </div>
                  <span className="inline-flex items-center gap-1 text-xs font-semibold text-brand-ink">
                    {action(r)} <ChevronRight className="size-4" aria-hidden />
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </Card>

        <aside className="flex min-w-0 flex-col gap-6 xl:sticky xl:top-20">
          <Card as="section" aria-labelledby="when-title">
            <CardHeader title={<span id="when-title">Session details</span>} />
            <CardBody className="flex flex-col gap-4 text-sm">
              <Item label="Date & time">
                <InterviewWhen startsAt={ref.starts_at} endsAt={ref.ends_at} timezone={ref.timezone} layout="stacked" />
                <span className="text-xs text-fg-subtle">
                  {formatDuration(durationMinutes(ref.starts_at, ref.ends_at))} · {ref.timezone.replace(/_/g, " ")}
                </span>
              </Item>
              {sessionStatus !== "cancelled" && (
                <Item label={ref.interview_type === "onsite" ? "Location" : "Shared meeting link"}>
                  {ref.interview_type === "onsite" ? (
                    <span className="inline-flex items-start gap-1.5">
                      <Building2 className="mt-0.5 size-4 shrink-0 text-fg-subtle" aria-hidden /> {ref.location ?? "To be confirmed"}
                    </span>
                  ) : joinable ? (
                    <>
                      <a href={ref.meeting_link!} target="_blank" rel="noopener noreferrer" className={buttonStyles({ size: "sm", className: "w-full" })}>
                        <Video className="size-4" aria-hidden /> Join meeting
                      </a>
                      <span className="text-xs break-all text-fg-subtle">{ref.meeting_link}</span>
                    </>
                  ) : (
                    <span className="text-fg-subtle">{ref.meeting_link ? "The session is over." : "To be confirmed"}</span>
                  )}
                </Item>
              )}
              <Item label="Instructions">{ref.instructions ? <p className="whitespace-pre-line text-fg-muted">{ref.instructions}</p> : <span className="text-fg-subtle">None</span>}</Item>
              <Item label="Panel">
                <span className="inline-flex items-start gap-1.5 text-fg-muted">
                  <Users className="mt-0.5 size-4 shrink-0 text-fg-subtle" aria-hidden /> {ref.panel.join(", ")}
                </span>
              </Item>
            </CardBody>
          </Card>
        </aside>
      </div>
    </>
  );
}

function action(r: AssignedInterview): string {
  if (r.status === "cancelled") return "View";
  if (r.feedback_id) return r.feedback_locked ? "View feedback" : "View / update feedback";
  if (r.feedback_locked) return "View";
  return isPast(r.starts_at) ? "Give feedback" : "View profile";
}

function FeedbackState({ r }: { r: AssignedInterview }) {
  if (r.status === "cancelled") return <span className="text-xs text-fg-subtle">No feedback needed</span>;
  if (r.feedback_id)
    return (
      <>
        <Badge tone="success" icon={<MessageSquareText className="size-3" aria-hidden />}>
          Feedback submitted
        </Badge>
        {r.feedback_recommendation && <FeedbackRecommendationBadge value={r.feedback_recommendation} />}
      </>
    );
  if (r.feedback_locked) return <span className="text-xs text-fg-subtle">Final decision recorded</span>;
  if (isPast(r.starts_at)) return <Badge tone="warning">Feedback due</Badge>;
  return <span className="text-xs text-fg-subtle">Feedback opens when the session starts</span>;
}

function Item({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-1">
      <span className="text-xs font-semibold text-fg-subtle">{label}</span>
      {children}
    </div>
  );
}
