import { CalendarCheck2, CalendarClock, CalendarDays, MessageSquareText, MessageSquareWarning } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense, type ReactNode } from "react";
import { InterviewStatusBadge, InterviewTypeBadge, FeedbackRecommendationBadge } from "@/components/interviews/interview-badges";
import { InterviewWhen } from "@/components/interviews/interview-when";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Card, CardHeader } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { LocalTime } from "@/components/ui/local-time";
import { PageHeader } from "@/components/ui/page-header";
import { SectionError } from "@/components/ui/section-error";
import { Skeleton } from "@/components/ui/skeleton";
import { StatCard } from "@/components/ui/stat-card";
import { listMyAssignedInterviews, requireInterviewerPage, type AssignedInterview } from "@/lib/interviews/interviewer";
import { addDays, dayStartUtc, isPast, ORG_TIMEZONE, todayKey } from "@/lib/interviews/time";

export const metadata: Metadata = { title: "My interviews" };

export default function InterviewerDashboardPage() {
  return (
    <div className="flex flex-col gap-6">
      <PageHeader title="My interviews" description="Interviews assigned to you. Open one for the candidate's background, the job requirements, the resume and the feedback form." />
      <Suspense fallback={<Skeleton className="h-96 rounded-2xl" />}>
        <Content />
      </Suspense>
    </div>
  );
}

const needsFeedback = (i: AssignedInterview) => i.status !== "cancelled" && !i.feedback_id && !i.feedback_locked && isPast(i.starts_at);

/** Buckets for the dashboard. Every list is limited to the signed-in interviewer's assignments (my_assigned_interviews). */
function bucket(rows: AssignedInterview[]) {
  const key = todayKey(ORG_TIMEZONE);
  const dayStart = dayStartUtc(key, ORG_TIMEZONE).getTime();
  const dayEnd = dayStartUtc(addDays(key, 1), ORG_TIMEZONE).getTime();
  const isToday = (r: AssignedInterview) => {
    const t = new Date(r.starts_at).getTime();
    return r.status !== "cancelled" && t >= dayStart && t < dayEnd;
  };
  const today = rows.filter(isToday);
  return {
    today,
    upcoming: rows.filter((r) => r.status === "scheduled" && !isPast(r.ends_at) && !isToday(r)),
    pending: rows.filter(needsFeedback),
    recentFeedback: rows
      .filter((r) => r.feedback_id && r.feedback_updated_at)
      .sort((a, b) => b.feedback_updated_at!.localeCompare(a.feedback_updated_at!))
      .slice(0, 5),
    completed: rows.filter((r) => r.status === "completed").sort((a, b) => b.starts_at.localeCompare(a.starts_at)),
    cancelled: rows.filter((r) => r.status === "cancelled").sort((a, b) => b.starts_at.localeCompare(a.starts_at)),
  };
}

async function Content() {
  await connection();
  const auth = await requireInterviewerPage("/interviewer/interviews");
  if ("error" in auth) return <Alert tone="warning" title="No interviewer access">{auth.error}</Alert>;
  const rows = await listMyAssignedInterviews(auth.session.client).catch((err: unknown) => err as Error);
  if (rows instanceof Error) {
    console.error(rows);
    return <SectionError title="Your interviews could not be loaded" error={rows} />;
  }
  const b = bucket(rows);

  return (
    <>
      <p className="-mt-3 text-sm text-fg-muted">Signed in as {auth.session.name}</p>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4 sm:gap-4">
        <StatCard label="Today" value={b.today.length} icon={CalendarDays} tone="brand" />
        <StatCard label="Upcoming" value={b.upcoming.length} icon={CalendarClock} tone="info" />
        <StatCard label="Feedback to submit" value={b.pending.length} icon={MessageSquareWarning} tone="warning" />
        <StatCard label="Completed" value={b.completed.length} icon={CalendarCheck2} tone="success" />
      </div>

      <List title="Today" description="Your interviews today." rows={b.today} empty="No interviews today." />
      <List title="Feedback to submit" description="These interviews have started — share your evaluation while it's fresh." rows={b.pending} empty="You're all caught up." />
      <List title="Upcoming" description="Scheduled interviews after today, soonest first." rows={b.upcoming} empty="No upcoming interviews assigned to you." />
      <RecentFeedback rows={b.recentFeedback} />
      <List title="Completed" description="Interviews HR has marked as completed, most recent first." rows={b.completed} empty="No completed interviews yet." />
      {b.cancelled.length > 0 && <List title="Cancelled" description="Interviews that were cancelled. No feedback is needed." rows={b.cancelled} />}
    </>
  );
}

function Rows({ rows, aside }: { rows: AssignedInterview[]; aside?: (r: AssignedInterview) => ReactNode }) {
  return (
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
          <div className="flex flex-wrap items-center gap-2 text-xs text-fg-muted sm:justify-end">{aside ? aside(r) : <When r={r} />}</div>
        </li>
      ))}
    </ul>
  );
}

function When({ r }: { r: AssignedInterview }) {
  return (
    <>
      <InterviewWhen startsAt={r.starts_at} endsAt={r.ends_at} timezone={r.timezone} />
      <InterviewTypeBadge type={r.interview_type} />
    </>
  );
}

function List({ title, description, rows, empty }: { title: string; description: string; rows: AssignedInterview[]; empty?: string }) {
  return (
    <Card as="section" aria-label={title}>
      <CardHeader title={title} description={description} action={rows.length > 0 ? <Badge>{rows.length}</Badge> : undefined} />
      {rows.length === 0 ? <EmptyState icon={<CalendarClock />} title={empty ?? "Nothing here"} className="py-8" /> : <Rows rows={rows} />}
    </Card>
  );
}

function RecentFeedback({ rows }: { rows: AssignedInterview[] }) {
  return (
    <Card as="section" aria-label="Recently submitted feedback">
      <CardHeader title="Recently submitted feedback" description="Your latest evaluations. You can update one until HR records a final decision." />
      {rows.length === 0 ? (
        <EmptyState icon={<MessageSquareText />} title="No feedback submitted yet" className="py-8" />
      ) : (
        <Rows
          rows={rows}
          aside={(r) => (
            <>
              {r.feedback_recommendation && <FeedbackRecommendationBadge value={r.feedback_recommendation} />}
              <span>
                {r.feedback_updated_at && r.feedback_submitted_at && r.feedback_updated_at !== r.feedback_submitted_at ? "Updated" : "Submitted"} <LocalTime iso={r.feedback_updated_at!} />
              </span>
            </>
          )}
        />
      )}
    </Card>
  );
}
