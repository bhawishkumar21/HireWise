import { Building2, CalendarClock, ClipboardList, Info, Video } from "lucide-react";
import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import { GroupInterviewBadge, InterviewStatusBadge, InterviewTypeBadge } from "@/components/interviews/interview-badges";
import { InterviewWhen } from "@/components/interviews/interview-when";
import { Alert } from "@/components/ui/alert";
import { ButtonLink, buttonStyles } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { LocalTime } from "@/components/ui/local-time";
import { PageHeader } from "@/components/ui/page-header";
import { SectionError } from "@/components/ui/section-error";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/cn";
import { listMyInterviews, type MyInterview } from "@/lib/interviews/portal";
import { durationMinutes, formatDuration, isPast } from "@/lib/interviews/time";
import { requireCandidate } from "@/lib/portal";

export const metadata: Metadata = { title: "My interviews" };

export default function MyInterviewsPage() {
  return (
    <div className="mx-auto flex max-w-4xl flex-col gap-6">
      <PageHeader
        eyebrow="My interviews"
        title="Your interviews"
        description="Upcoming and past interviews for your applications. If you need to change a time, reply to your recruiter — interviews can't be moved from here."
        actions={
          <ButtonLink href="/portal/applications" variant="secondary">
            <ClipboardList className="size-4" aria-hidden /> My applications
          </ButtonLink>
        }
      />
      <Suspense fallback={<Skeleton className="h-80 rounded-2xl" />}>
        <Interviews />
      </Suspense>
    </div>
  );
}

async function Interviews() {
  await connection();
  const auth = await requireCandidate("/portal/interviews");
  if ("error" in auth) return <Alert tone="warning" title="We couldn't open your profile">{auth.error}</Alert>;
  const rows = await listMyInterviews(auth.session.client).catch((err: unknown) => err as Error);
  if (rows instanceof Error) {
    console.error(rows);
    return <SectionError title="Your interviews could not be loaded" error={rows} />;
  }
  if (rows.length === 0) {
    return (
      <Card>
        <EmptyState
          icon={<CalendarClock />}
          title="No interviews yet"
          description="When a recruiter schedules an interview for one of your applications, the date, time and joining details appear here."
          action={<ButtonLink href="/portal/jobs">Browse jobs</ButtonLink>}
        />
      </Card>
    );
  }
  const upcoming = rows.filter((r) => r.status === "scheduled" && !isPast(r.ends_at));
  const past = rows.filter((r) => !upcoming.includes(r)).reverse();

  return (
    <>
      <section aria-labelledby="upcoming-title" className="flex flex-col gap-3">
        <h2 id="upcoming-title" className="text-base font-bold text-fg">
          Upcoming
        </h2>
        {upcoming.length === 0 ? (
          <Card className="px-5 py-6 text-sm text-fg-muted">No upcoming interviews right now.</Card>
        ) : (
          <ul className="flex flex-col gap-4">
            {upcoming.map((r) => (
              <li key={r.interview_id}>
                <InterviewItem it={r} highlight />
              </li>
            ))}
          </ul>
        )}
      </section>
      {past.length > 0 && (
        <section aria-labelledby="past-title" className="flex flex-col gap-3">
          <h2 id="past-title" className="text-base font-bold text-fg">
            Past interviews
          </h2>
          <ul className="flex flex-col gap-3">
            {past.map((r) => (
              <li key={r.interview_id}>
                <InterviewItem it={r} />
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  );
}

function InterviewItem({ it, highlight = false }: { it: MyInterview; highlight?: boolean }) {
  const ended = it.status === "scheduled" && isPast(it.ends_at);
  return (
    <Card as="article" className={cn("flex flex-col gap-4 p-5 sm:p-6", highlight && "border-brand/25")}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="eyebrow">{it.round_name}</p>
          <h3 className="text-lg font-bold tracking-tight text-fg">{it.job_title}</h3>
          <p className="text-sm text-fg-muted">{it.department}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {ended ? <span className="text-xs font-semibold text-fg-subtle">Awaiting update</span> : <InterviewStatusBadge status={it.status} size="md" />}
          <InterviewTypeBadge type={it.interview_type} />
          {it.is_group && <GroupInterviewBadge />}
        </div>
      </div>
      {it.is_group && it.status !== "cancelled" && (
        <p className="-mt-1 text-xs text-fg-muted">This is a group interview: other candidates for this role join the same session.</p>
      )}

      <div className="grid gap-4 text-sm sm:grid-cols-2">
        <div>
          <p className="text-xs font-semibold text-fg-subtle">Date &amp; time</p>
          <p className={cn("mt-1 text-fg", it.status === "cancelled" && "line-through decoration-fg-subtle/60")}>
            <InterviewWhen startsAt={it.starts_at} endsAt={it.ends_at} timezone={it.timezone} layout="stacked" />
          </p>
          <p className="mt-0.5 text-xs text-fg-subtle">
            {formatDuration(durationMinutes(it.starts_at, it.ends_at))} · in your time: <LocalTime iso={it.starts_at} />
          </p>
        </div>
        {it.status !== "cancelled" && (
          <div>
            <p className="text-xs font-semibold text-fg-subtle">{it.interview_type === "onsite" ? "Location" : "How to join"}</p>
            {it.interview_type === "onsite" ? (
              <p className="mt-1 inline-flex items-start gap-1.5 text-fg">
                <Building2 className="mt-0.5 size-4 shrink-0 text-fg-subtle" aria-hidden /> {it.location ?? "Your recruiter will confirm the address."}
              </p>
            ) : it.meeting_link ? (
              <a href={it.meeting_link} target="_blank" rel="noopener noreferrer" className={buttonStyles({ size: "sm", className: "mt-1" })}>
                <Video className="size-4" aria-hidden /> Join online interview
              </a>
            ) : (
              <p className="mt-1 text-fg-muted">The joining link will be shared by your recruiter.</p>
            )}
          </div>
        )}
      </div>

      {it.status === "cancelled" ? (
        <Alert tone="info">This interview was cancelled. Your recruiter will contact you if a new time is arranged.</Alert>
      ) : it.instructions ? (
        <div className="flex items-start gap-2 rounded-xl bg-subtle/70 px-4 py-3 text-sm">
          <Info className="mt-0.5 size-4 shrink-0 text-fg-subtle" aria-hidden />
          <p className="whitespace-pre-line text-fg-muted">{it.instructions}</p>
        </div>
      ) : null}
    </Card>
  );
}
