import { BriefcaseBusiness, CalendarCheck, CalendarPlus, ChevronRight, Plus, SquareKanban, UserCheck, Users } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { UpcomingInterviewsCard } from "@/components/interviews/interview-lists";
import { ButtonLink } from "@/components/ui/button";
import { Card, CardHeader } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/page-header";
import { SectionError } from "@/components/ui/section-error";
import { Skeleton } from "@/components/ui/skeleton";
import { StatCard } from "@/components/ui/stat-card";
import { requireHrPage } from "@/lib/hr-auth";
import { listUpcomingInterviews } from "@/lib/interviews/queries";
import { dateKeyIn, formatDayLabel, ORG_TIMEZONE, timeIn, todayKey } from "@/lib/interviews/time";
import { getHomeStats } from "@/lib/queries/hr-overview";

export const metadata: Metadata = { title: "Dashboard" };

/** The hiring process in order, each step linking to where it happens. */
const STEPS = [
  { title: "Create or manage jobs", text: "Publish an opening so candidates can apply.", href: "/hr/jobs" },
  { title: "View applicants", text: "See everyone who applied, by job.", href: "/hr/candidates" },
  { title: "Review CVs and screening results", text: "Open a candidate to read their CV and AI match score.", href: "/hr/candidates" },
  { title: "Move candidates through the pipeline", text: "Drag a candidate to the next stage. Shortlisting, selecting or rejecting emails them.", href: "/hr/pipeline" },
  { title: "Schedule interviews", text: "Book interviews for shortlisted candidates.", href: "/hr/interviews" },
  { title: "Make final hiring decisions", text: "Select or reject candidates after their interviews.", href: "/hr/decisions" },
];

export default function DashboardPage() {
  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Dashboard"
        description="Your hiring at a glance."
        actions={
          <>
            <ButtonLink href="/hr/candidates" variant="secondary">
              <Users className="size-4" aria-hidden /> View candidates
            </ButtonLink>
            <ButtonLink href="/hr/pipeline" variant="secondary">
              <SquareKanban className="size-4" aria-hidden /> Open pipeline
            </ButtonLink>
            <ButtonLink href="/hr/interviews" variant="secondary">
              <CalendarPlus className="size-4" aria-hidden /> View interviews
            </ButtonLink>
            <ButtonLink href="/hr/jobs/new">
              <Plus className="size-4" aria-hidden /> Create job
            </ButtonLink>
          </>
        }
      />

      <Suspense fallback={<StatsSkeleton />}>
        <Stats />
      </Suspense>

      <div className="grid items-stretch gap-6 xl:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)]">
        <Suspense fallback={<Skeleton className="h-80 rounded-3xl" />}>
          <TodayPanel />
        </Suspense>
        <Card as="section" aria-labelledby="workflow-title">
          <CardHeader title={<span id="workflow-title">How hiring works</span>} description="Follow these steps from opening a job to hiring." />
          <ol className="flex flex-col p-3">
            {STEPS.map((s, i) => (
              <li key={s.title}>
                <Link href={s.href} className="group flex items-center gap-3 rounded-xl px-2.5 py-2.5 transition-colors hover:bg-subtle">
                  <span className="inline-flex size-8 shrink-0 items-center justify-center rounded-full border border-brand/20 bg-brand-soft text-sm font-bold text-brand-ink tabular-nums">
                    {i + 1}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-semibold text-fg">{s.title}</span>
                    <span className="block text-xs text-fg-subtle">{s.text}</span>
                  </span>
                  <ChevronRight className="size-4 shrink-0 text-fg-subtle transition-transform group-hover:translate-x-0.5" aria-hidden />
                </Link>
              </li>
            ))}
          </ol>
        </Card>
      </div>

      <Suspense fallback={<Skeleton className="h-80 rounded-2xl" />}>
        <Upcoming />
      </Suspense>
    </div>
  );
}

async function Stats() {
  await connection();
  await requireHrPage();
  const s = await getHomeStats().catch((err: unknown) => err as Error);
  if (s instanceof Error) {
    console.error(s);
    return <SectionError title="Dashboard numbers could not be loaded" error={s} />;
  }
  return (
    <section aria-label="Overview" className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
      <StatCard label="Active jobs" value={s.activeJobs} icon={BriefcaseBusiness} tone="success" hint="Open for applications" href="/hr/jobs?status=published" />
      <StatCard label="Total applicants" value={s.applicants} icon={Users} tone="info" hint="People who applied" href="/hr/candidates" />
      <StatCard label="Upcoming interviews" value={s.upcomingInterviews} icon={CalendarCheck} tone="warning" hint="Scheduled, not yet held" href="/hr/interviews" />
      <StatCard label="Selected candidates" value={s.selected} icon={UserCheck} tone="ai" hint="Offered the job" href="/hr/decisions" />
    </section>
  );
}

/** Today's remaining interviews (scheduled, not yet ended), in the organisation zone. */
async function TodayPanel() {
  await connection();
  await requireHrPage();
  const rows = await listUpcomingInterviews(30).catch((err: unknown) => err as Error);
  if (rows instanceof Error) {
    console.error(rows);
    return <SectionError title="Today's interviews could not be loaded" error={rows} />;
  }
  const today = todayKey();
  const list = rows.filter((r) => dateKeyIn(r.starts_at, ORG_TIMEZONE) === today);
  return (
    <section aria-labelledby="today-title" className="flex flex-col neon-panel relative overflow-hidden rounded-3xl p-6 sm:p-7">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h2 id="today-title" className="text-sm font-semibold text-white/65">
            Today <span className="text-white/45">· {formatDayLabel(today, { weekday: "long", month: "long" })}</span>
          </h2>
          <p className="font-display text-[5rem] leading-[0.82] font-bold tracking-[-0.06em] tabular-nums">{Number(today.slice(8))}</p>
        </div>
        <Link href="/hr/interviews/calendar" className="inline-flex h-9 items-center rounded-full bg-white/15 px-4 text-xs font-semibold transition-colors hover:bg-white/25">
          Open calendar
        </Link>
      </div>
      <p className="mt-4 text-sm text-white/70">{list.length === 0 ? "No more interviews today." : `${list.length} interview${list.length === 1 ? "" : "s"} still to come`}</p>
      <ol className="mt-3 flex flex-col gap-2">
        {list.slice(0, 4).map((r) => (
          <li key={r.interview_id}>
            <Link href={`/hr/interviews/${r.interview_id}`} className="grid grid-cols-[3.5rem_minmax(0,1fr)] gap-3 rounded-2xl bg-white/[0.1] p-3 ring-1 ring-white/10 transition-colors hover:bg-white/[0.17]">
              <span className="text-sm leading-tight font-semibold tabular-nums">
                {timeIn(r.starts_at, ORG_TIMEZONE)}
                <span className="block text-xs font-medium text-white/55">{timeIn(r.ends_at, ORG_TIMEZONE)}</span>
              </span>
              <span className="min-w-0">
                <span className="block truncate text-sm font-semibold">{r.candidate_name}</span>
                <span className="block truncate text-xs text-white/70">
                  {r.round_name} · {r.job_title}
                </span>
              </span>
            </Link>
          </li>
        ))}
      </ol>
      {list.length > 4 && (
        <Link href="/hr/interviews/calendar" className="mt-3 text-xs font-semibold text-white/80 hover:text-white">
          +{list.length - 4} more today
        </Link>
      )}
    </section>
  );
}

async function Upcoming() {
  await connection();
  await requireHrPage();
  const rows = await listUpcomingInterviews(5).catch((err: unknown) => err as Error);
  if (rows instanceof Error) {
    console.error(rows);
    return <SectionError title="Upcoming interviews could not be loaded" error={rows} />;
  }
  return (
    <UpcomingInterviewsCard
      rows={rows}
      action={
        <Link href="/hr/interviews" className="text-xs font-semibold whitespace-nowrap text-brand-ink hover:underline">
          All interviews
        </Link>
      }
    />
  );
}

function StatsSkeleton() {
  return (
    <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4" aria-hidden>
      {[0, 1, 2, 3].map((i) => (
        <Skeleton key={i} className="h-[8.5rem] rounded-2xl" />
      ))}
    </div>
  );
}
