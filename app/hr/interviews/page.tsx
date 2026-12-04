import { CalendarClock, CalendarDays, CalendarPlus, SearchX } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { InterviewListFilters } from "@/components/interviews/interview-filters";
import { InterviewsTable } from "@/components/interviews/interviews-table";
import { InterviewsTabs } from "@/components/interviews/interviews-tabs";
import { InterviewWhen } from "@/components/interviews/interview-when";
import { Alert } from "@/components/ui/alert";
import { ButtonLink } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { Pagination } from "@/components/ui/pagination";
import { SectionError } from "@/components/ui/section-error";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/cn";
import { requireHrPage } from "@/lib/hr-auth";
import {
  listAwaitingCompletion,
  listInterviewFilterOptions,
  listInterviews,
  parseInterviewListParams,
  type InterviewListParams,
  type InterviewListView,
} from "@/lib/interviews/queries";
import { ORG_TIMEZONE } from "@/lib/interviews/time";

export const metadata: Metadata = { title: "Interviews" };

type SP = PageProps<"/hr/interviews">["searchParams"];

const VIEWS: { key: InterviewListView; label: string; empty: string }[] = [
  { key: "upcoming", label: "Upcoming", empty: "No upcoming interviews." },
  { key: "rescheduled", label: "Rescheduled", empty: "No interview has been rescheduled." },
  { key: "completed", label: "Completed", empty: "No completed interviews yet." },
  { key: "cancelled", label: "Cancelled", empty: "No cancelled interviews." },
  { key: "all", label: "All", empty: "No interviews yet." },
];

export default function InterviewsPage({ searchParams }: PageProps<"/hr/interviews">) {
  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Interviews"
        description={`Schedule and track interviews for shortlisted candidates. Times are shown in ${ORG_TIMEZONE.replace(/_/g, " ")}.`}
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

      <Suspense fallback={null}>
        <Overdue />
      </Suspense>

      <Card as="section" aria-label="Interviews" className="overflow-hidden">
        <Suspense fallback={<Skeleton className="mx-5 my-4 h-9 rounded-lg sm:mx-6" />}>
          <ListHeader searchParams={searchParams} />
        </Suspense>
        <Suspense fallback={<Skeleton className="mx-5 mb-5 h-72 rounded-xl sm:mx-6" />}>
          <Results searchParams={searchParams} />
        </Suspense>
      </Card>
    </div>
  );
}

/** Interviews whose time has passed but that nobody marked as completed. */
async function Overdue() {
  await connection();
  await requireHrPage();
  const rows = await listAwaitingCompletion(5).catch(() => []);
  if (rows.length === 0) return null;
  return (
    <Alert tone="warning" title={`${rows.length === 5 ? "5+" : rows.length} interview${rows.length === 1 ? " has" : "s have"} ended — open ${rows.length === 1 ? "it" : "them"} to mark as completed`}>
      <ul className="mt-1 flex flex-col gap-0.5">
        {rows.map((r) => (
          <li key={r.interview_id}>
            <Link href={`/hr/interviews/${r.interview_id}`} className="font-semibold text-fg hover:underline">
              {r.candidate_name} — {r.round_name}
            </Link>{" "}
            · <InterviewWhen startsAt={r.starts_at} endsAt={r.ends_at} timezone={r.timezone} />
          </li>
        ))}
      </ul>
    </Alert>
  );
}

function queryOf(p: InterviewListParams): Record<string, string> {
  const q: Record<string, string> = {};
  if (p.show !== "upcoming") q.show = p.show;
  if (p.q) q.q = p.q;
  if (p.interviewer) q.interviewer = p.interviewer;
  if (p.job) q.job = p.job;
  return q;
}

async function ListHeader({ searchParams }: { searchParams: SP }) {
  await connection();
  await requireHrPage();
  const p = parseInterviewListParams(await searchParams);
  const opts = await listInterviewFilterOptions().catch((err: unknown) => err as Error);
  const keep = queryOf(p);
  delete keep.show;
  return (
    <>
      <nav aria-label="Interview views" className="flex gap-1 overflow-x-auto px-5 pt-4 pb-3 sm:px-6">
        {VIEWS.map((v) => {
          const qs = new URLSearchParams({ ...keep, ...(v.key === "upcoming" ? {} : { show: v.key }) }).toString();
          return (
            <Link
              key={v.key}
              href={qs ? `/hr/interviews?${qs}` : "/hr/interviews"}
              aria-current={p.show === v.key ? "page" : undefined}
              className={cn(
                "inline-flex h-9 shrink-0 items-center rounded-lg px-3 text-sm font-semibold transition-colors",
                p.show === v.key ? "bg-brand-soft text-brand-ink" : "text-fg-muted hover:bg-subtle hover:text-fg",
              )}
            >
              {v.label}
            </Link>
          );
        })}
      </nav>
      {opts instanceof Error ? (
        <SectionError title="Filters could not be loaded" error={opts} className="mx-5 mb-4 sm:mx-6" />
      ) : (
        <InterviewListFilters jobs={opts.jobs} interviewers={opts.interviewers} />
      )}
    </>
  );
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
    const filtered = Boolean(p.q || p.job || p.interviewer);
    return filtered ? (
      <EmptyState icon={<SearchX />} title="No interviews match these filters" description="Try another job or interviewer, or clear the filters." />
    ) : (
      <EmptyState
        icon={<CalendarClock />}
        title={VIEWS.find((v) => v.key === p.show)?.empty ?? "No interviews"}
        description="Interviews can be scheduled for shortlisted candidates."
        action={
          <ButtonLink href="/hr/interviews/new" size="sm">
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
