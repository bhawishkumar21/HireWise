import { CalendarCheck2, CalendarClock, MessageSquareWarning } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { InterviewStatusBadge, InterviewTypeBadge } from "@/components/interviews/interview-badges";
import { InterviewWhen } from "@/components/interviews/interview-when";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Card, CardHeader } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { SectionError } from "@/components/ui/section-error";
import { Skeleton } from "@/components/ui/skeleton";
import { StatCard } from "@/components/ui/stat-card";
import { listMyAssignedInterviews, requireInterviewerPage, type AssignedInterview } from "@/lib/interviews/interviewer";
import { isPast } from "@/lib/interviews/time";

export const metadata: Metadata = { title: "My interviews" };

export default function MyAssignedInterviewsPage() {
  return (
    <div className="flex flex-col gap-6">
      <PageHeader title="My interviews" description="Interviews you're assigned to. Open one for the candidate's background, the job requirements and the feedback form." />
      <Suspense fallback={<Skeleton className="h-96 rounded-2xl" />}>
        <Content />
      </Suspense>
    </div>
  );
}

const needsFeedback = (i: AssignedInterview) => i.status !== "cancelled" && !i.feedback_id && !i.feedback_locked && isPast(i.starts_at);

async function Content() {
  await connection();
  const auth = await requireInterviewerPage("/interviewer/interviews");
  if ("error" in auth) return <Alert tone="warning" title="No interviewer access">{auth.error}</Alert>;
  const rows = await listMyAssignedInterviews(auth.session.client).catch((err: unknown) => err as Error);
  if (rows instanceof Error) {
    console.error(rows);
    return <SectionError title="Your interviews could not be loaded" error={rows} />;
  }
  const upcoming = rows.filter((r) => r.status === "scheduled" && !isPast(r.ends_at));
  const pending = rows.filter(needsFeedback);
  const past = rows.filter((r) => !upcoming.includes(r)).reverse();

  return (
    <>
      <p className="-mt-3 text-sm text-fg-muted">Signed in as {auth.session.name}</p>
      <div className="grid grid-cols-1 gap-3 min-[420px]:grid-cols-3 sm:gap-4">
        <StatCard label="Upcoming" value={upcoming.length} icon={CalendarClock} tone="info" />
        <StatCard label="Feedback to submit" value={pending.length} icon={MessageSquareWarning} tone="warning" />
        <StatCard label="Feedback submitted" value={rows.filter((r) => r.feedback_id).length} icon={CalendarCheck2} tone="success" />
      </div>
      {pending.length > 0 && <List title="Feedback to submit" description="These interviews have started — share your evaluation while it's fresh." rows={pending} />}
      <List title="Upcoming" description="Scheduled interviews, soonest first." rows={upcoming} empty="No upcoming interviews assigned to you." />
      <List title="Past & cancelled" description="Completed, cancelled and ended interviews." rows={past} empty="Nothing here yet." />
    </>
  );
}

function List({ title, description, rows, empty }: { title: string; description: string; rows: AssignedInterview[]; empty?: string }) {
  return (
    <Card as="section" aria-label={title}>
      <CardHeader title={title} description={description} />
      {rows.length === 0 ? (
        <EmptyState icon={<CalendarClock />} title={empty ?? "Nothing here"} className="py-8" />
      ) : (
        <ul className="flex flex-col divide-y divide-line px-5 py-1 sm:px-6">
          {rows.map((r) => (
            <li key={r.interview_id} className="flex flex-col gap-2 py-3.5 sm:flex-row sm:items-center">
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <Link href={`/interviewer/interviews/${r.interview_id}`} className="text-sm font-semibold text-fg hover:text-brand-ink hover:underline">
                    {r.candidate_name}
                  </Link>
                  <InterviewStatusBadge status={r.status} />
                  {r.feedback_id ? <Badge tone="success">Feedback submitted</Badge> : needsFeedback(r) ? <Badge tone="warning">Feedback due</Badge> : null}
                </div>
                <p className="truncate text-xs text-fg-muted">
                  {r.job_title} · {r.round_name}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2 text-xs text-fg-muted sm:justify-end">
                <InterviewWhen startsAt={r.starts_at} endsAt={r.ends_at} timezone={r.timezone} />
                <InterviewTypeBadge type={r.interview_type} />
              </div>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}
