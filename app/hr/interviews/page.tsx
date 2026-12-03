import { CalendarCheck2, CalendarClock, CalendarDays, CalendarPlus, CalendarRange, CalendarX2, ClipboardList, MessageSquareWarning, SearchX } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { InterviewListFilters } from "@/components/interviews/interview-filters";
import { InterviewActivityCard, UpcomingInterviewsCard } from "@/components/interviews/interview-lists";
import { InterviewsTable } from "@/components/interviews/interviews-table";
import { InterviewsTabs } from "@/components/interviews/interviews-tabs";
import { InterviewWhen } from "@/components/interviews/interview-when";
import { Alert } from "@/components/ui/alert";
import { ButtonLink } from "@/components/ui/button";
import { Card, CardHeader } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { Pagination } from "@/components/ui/pagination";
import { SectionError } from "@/components/ui/section-error";
import { Skeleton } from "@/components/ui/skeleton";
import { StatCard } from "@/components/ui/stat-card";
import { requireHrPage } from "@/lib/hr-auth";
import {
  getInterviewStats,
  listAwaitingCompletion,
  listInterviewFilterOptions,
  listInterviews,
  listRecentActivity,
  listUpcomingInterviews,
  parseInterviewListParams,
  type InterviewListParams,
} from "@/lib/interviews/queries";
import { ORG_TIMEZONE } from "@/lib/interviews/time";

export const metadata: Metadata = { title: "Interviews" };

type SP = PageProps<"/hr/interviews">["searchParams"];

export default function InterviewsPage({ searchParams }: PageProps<"/hr/interviews">) {
  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        eyebrow="Hiring"
        title="Interviews"
        description={`Schedule rounds, assign interviewers, collect feedback and record decisions. Calendar days use ${ORG_TIMEZONE.replace(/_/g, " ")}.`}
        actions={
          <>
            <ButtonLink href="/hr/interviews/calendar" variant="secondary">
              <CalendarDays className="size-4" aria-hidden /> Calendar
            </ButtonLink>
            <ButtonLink href="/hr/interviews/new">
              <CalendarPlus className="size-4" aria-hidden /> Schedule interview
            </ButtonLink>
          </>
        }
      />
      <InterviewsTabs />

      <Suspense fallback={<StatsSkeleton />}>
        <Stats />
      </Suspense>

      <Suspense fallback={<Skeleton className="h-96 rounded-2xl" />}>
        <Overview />
      </Suspense>

      <Card as="section" aria-labelledby="all-title" className="overflow-hidden">
        <CardHeader title={<span id="all-title">All interviews</span>} description="Every interview, including completed and cancelled ones. Filter by status, interviewer, job, type or date." className="pb-4" />
        <Suspense fallback={<Skeleton className="mx-5 mb-4 h-9 rounded-lg sm:mx-6" />}>
          <Filters />
        </Suspense>
        <Suspense fallback={<Skeleton className="mx-5 mb-5 h-72 rounded-xl sm:mx-6" />}>
          <Results searchParams={searchParams} />
        </Suspense>
      </Card>
    </div>
  );
}

async function Stats() {
  await connection();
  await requireHrPage();
  const s = await getInterviewStats().catch((err: unknown) => err as Error);
  if (s instanceof Error) {
    console.error(s);
    return <SectionError title="Interview statistics could not be loaded" error={s} />;
  }
  return (
    <div className="grid grid-cols-1 gap-3 min-[420px]:grid-cols-2 sm:gap-4 lg:grid-cols-3 2xl:grid-cols-6">
      <StatCard label="Total interviews" value={s.total} icon={ClipboardList} tone="brand" hint="All rounds, all time" />
      <StatCard label="Upcoming" value={s.upcoming} icon={CalendarClock} tone="info" hint="Scheduled, not started" href="/hr/interviews?status=scheduled" />
      <StatCard label="Today" value={s.today} icon={CalendarRange} tone="ai" hint="Scheduled for today" href="/hr/interviews/calendar?view=day" />
      <StatCard label="Completed" value={s.completed} icon={CalendarCheck2} tone="success" href="/hr/interviews?status=completed" />
      <StatCard label="Cancelled" value={s.cancelled} icon={CalendarX2} tone="danger" href="/hr/interviews?status=cancelled" />
      <StatCard label="Pending feedback" value={s.pending_feedback} icon={MessageSquareWarning} tone="warning" hint="Held, feedback missing" />
    </div>
  );
}

async function Overview() {
  await connection();
  await requireHrPage();
  const [upcoming, activity, overdue] = await Promise.allSettled([listUpcomingInterviews(6), listRecentActivity(8), listAwaitingCompletion(5)]);
  return (
    <div className="flex flex-col gap-6">
      {overdue.status === "fulfilled" && overdue.value.length > 0 && (
        <Alert tone="warning" title={`${overdue.value.length === 5 ? "5+" : overdue.value.length} interview${overdue.value.length === 1 ? " has" : "s have"} ended but not been marked completed`}>
          <ul className="mt-1 flex flex-col gap-0.5">
            {overdue.value.map((r) => (
              <li key={r.interview_id}>
                <Link href={`/hr/interviews/${r.interview_id}`} className="font-semibold text-fg hover:underline">
                  {r.candidate_name} — {r.round_name}
                </Link>{" "}
                · <InterviewWhen startsAt={r.starts_at} endsAt={r.ends_at} timezone={r.timezone} />
              </li>
            ))}
          </ul>
        </Alert>
      )}
      <div className="grid items-start gap-6 xl:grid-cols-[1.5fr_1fr]">
        {upcoming.status === "fulfilled" ? (
          <UpcomingInterviewsCard rows={upcoming.value} action={<Link href="/hr/interviews/calendar?view=week" className="text-xs font-semibold whitespace-nowrap text-brand-ink hover:underline">This week</Link>} />
        ) : (
          <SectionError title="Upcoming interviews could not be loaded" error={upcoming.reason} />
        )}
        {activity.status === "fulfilled" ? <InterviewActivityCard rows={activity.value} /> : <SectionError title="Recent activity could not be loaded" error={activity.reason} />}
      </div>
    </div>
  );
}

async function Filters() {
  await connection();
  await requireHrPage();
  const opts = await listInterviewFilterOptions().catch((err: unknown) => err as Error);
  if (opts instanceof Error) {
    console.error(opts);
    return <SectionError title="Filters could not be loaded" error={opts} className="mx-5 mb-4 sm:mx-6" />;
  }
  return <InterviewListFilters jobs={opts.jobs} interviewers={opts.interviewers} />;
}

function queryOf(p: InterviewListParams): Record<string, string> {
  const q: Record<string, string> = {};
  if (p.q) q.q = p.q;
  if (p.status !== "all") q.status = p.status;
  if (p.interviewer) q.interviewer = p.interviewer;
  if (p.job) q.job = p.job;
  if (p.type !== "all") q.type = p.type;
  if (p.from) q.from = p.from;
  if (p.to) q.to = p.to;
  return q;
}

async function Results({ searchParams }: { searchParams: SP }) {
  await connection();
  await requireHrPage();
  const p = parseInterviewListParams(await searchParams);
  const page = await listInterviews(p).catch((err: unknown) => err as Error);
  if (page instanceof Error) {
    console.error(page);
    return <SectionError title="Interviews could not be loaded" error={page} className="mx-5 mb-5 sm:mx-6" />;
  }
  const query = queryOf(p);
  if (page.rows.length === 0) {
    return Object.keys(query).length > 0 ? (
      <EmptyState icon={<SearchX />} title="No interviews match these filters" description="Try another status, interviewer, job or date range." />
    ) : (
      <EmptyState
        icon={<CalendarClock />}
        title="No interviews yet"
        description="Schedule the first interview for a shortlisted application."
        action={
          <ButtonLink href="/hr/interviews/new">
            <CalendarPlus className="size-4" aria-hidden /> Schedule interview
          </ButtonLink>
        }
      />
    );
  }
  return (
    <>
      <InterviewsTable rows={page.rows} />
      <Pagination page={page.page} pageSize={page.pageSize} total={page.total} pathname="/hr/interviews" params={query} noun="interviews" />
    </>
  );
}

function StatsSkeleton() {
  return (
    <div className="grid grid-cols-1 gap-3 min-[420px]:grid-cols-2 sm:gap-4 lg:grid-cols-3 2xl:grid-cols-6" aria-hidden>
      {Array.from({ length: 6 }, (_, i) => (
        <Skeleton key={i} className="h-[8.5rem] rounded-2xl" />
      ))}
    </div>
  );
}
