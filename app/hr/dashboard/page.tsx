import { requireHrPage } from "@/lib/hr-auth";
import { Plus } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { AiOverview } from "@/components/dashboard/ai-overview";
import { HiringFunnel } from "@/components/dashboard/hiring-funnel";
import { PipelineOverview } from "@/components/dashboard/pipeline-overview";
import { QuickActions } from "@/components/dashboard/quick-actions";
import { RecentApplications } from "@/components/dashboard/recent-applications";
import { RecentJobs } from "@/components/dashboard/recent-jobs";
import { StatOverview } from "@/components/dashboard/stat-overview";
import { StatusDistribution } from "@/components/dashboard/status-distribution";
import { UpcomingInterviewsCard } from "@/components/interviews/interview-lists";
import { ButtonLink } from "@/components/ui/button";
import { PageHeader } from "@/components/ui/page-header";
import { SectionError } from "@/components/ui/section-error";
import { Skeleton } from "@/components/ui/skeleton";
import {
  getDashboardSummary,
  listRecentApplications,
  parseApplicationListParams,
} from "@/lib/queries/dashboard";
import { listRecentJobs } from "@/lib/queries/jobs";
import { getAiSummary, listRecentScreenings } from "@/lib/ai/queries";
import { getPipelineDashboard } from "@/lib/applications/queries";
import { listUpcomingInterviews } from "@/lib/interviews/queries";

export const metadata: Metadata = { title: "Dashboard" };

type SearchParams = PageProps<"/hr/dashboard">["searchParams"];

export default function DashboardPage({ searchParams }: PageProps<"/hr/dashboard">) {
  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Dashboard"
        description="Your recruitment pipeline at a glance."
        actions={
          <ButtonLink href="/hr/jobs/new">
            <Plus className="size-4" aria-hidden /> Create job
          </ButtonLink>
        }
      />

      <Suspense fallback={<OverviewSkeleton />}>
        <OverviewSection />
      </Suspense>

      <Suspense fallback={<Skeleton className="h-[34rem] rounded-2xl" />}>
        <PipelineSection />
      </Suspense>

      <Suspense fallback={<Skeleton className="h-72 rounded-2xl" />}>
        <AiSection />
      </Suspense>

      <Suspense fallback={<Skeleton className="h-[30rem] rounded-2xl" />}>
        <ApplicationsSection searchParams={searchParams} />
      </Suspense>

      <Suspense
        fallback={
          <div className="grid gap-6 xl:grid-cols-[1.6fr_1fr]">
            <Skeleton className="h-80 rounded-2xl" />
            <Skeleton className="h-80 rounded-2xl" />
          </div>
        }
      >
        <JobsAndInterviewsSection />
      </Suspense>
    </div>
  );
}

async function OverviewSection() {
  await connection();
  await requireHrPage();
  const summary = await getDashboardSummary().catch((err: unknown) => err as Error);
  if (summary instanceof Error) {
    console.error(summary);
    return <SectionError title="Dashboard statistics could not be loaded" error={summary} />;
  }

  return (
    <>
      <StatOverview summary={summary} />
      <div className="grid gap-6 lg:grid-cols-2 xl:grid-cols-3">
        <StatusDistribution counts={summary.status_counts} />
        <HiringFunnel funnel={summary.funnel} />
        <div className="lg:col-span-2 xl:col-span-1">
          <QuickActions />
        </div>
      </div>
    </>
  );
}

/** Phase 5: pipeline counters, review queue and recent activity. */
async function PipelineSection() {
  await connection();
  await requireHrPage();
  const result = await Promise.all([getDashboardSummary(), getPipelineDashboard()]).catch((err: unknown) => err as Error);
  if (result instanceof Error) {
    console.error(result);
    return <SectionError title="Pipeline statistics could not be loaded" error={result} />;
  }
  const [summary, { needsReview, activity }] = result;
  return <PipelineOverview summary={summary} needsReview={needsReview} activity={activity} />;
}

/** Phase 4: AI parsing/screening counters and recent results. */
async function AiSection() {
  await connection();
  await requireHrPage();
  const result = await Promise.all([getAiSummary(), listRecentScreenings(5)]).catch((err: unknown) => err as Error);
  if (result instanceof Error) {
    console.error(result);
    return <SectionError title="AI screening statistics could not be loaded" error={result} />;
  }
  return <AiOverview summary={result[0]} recent={result[1]} />;
}

async function ApplicationsSection({ searchParams }: { searchParams: SearchParams }) {
  await connection();
  await requireHrPage();
  const params = parseApplicationListParams(await searchParams);
  const data = await listRecentApplications(params).catch((err: unknown) => err as Error);
  if (data instanceof Error) {
    console.error(data);
    return <SectionError title="Recent applications could not be loaded" error={data} />;
  }

  const query: Record<string, string> = {};
  if (params.q) query.q = params.q;
  if (params.status !== "all") query.status = params.status;
  if (params.sort !== "newest") query.sort = params.sort;

  return <RecentApplications data={data} query={query} filtered={Boolean(params.q || params.status !== "all")} />;
}

async function JobsAndInterviewsSection() {
  await connection();
  await requireHrPage();
  const [jobs, interviews] = await Promise.allSettled([listRecentJobs(5), listUpcomingInterviews(5)]);

  return (
    <div className="grid items-start gap-6 xl:grid-cols-[1.6fr_1fr]">
      {jobs.status === "fulfilled" ? (
        <RecentJobs jobs={jobs.value} />
      ) : (
        <SectionError title="Recent jobs could not be loaded" error={jobs.reason} />
      )}
      {interviews.status === "fulfilled" ? (
        <UpcomingInterviewsCard
          rows={interviews.value}
          action={
            <Link href="/hr/interviews" className="text-xs font-semibold whitespace-nowrap text-brand-ink hover:underline">
              All interviews
            </Link>
          }
        />
      ) : (
        <SectionError title="Upcoming interviews could not be loaded" error={interviews.reason} />
      )}
    </div>
  );
}

function OverviewSkeleton() {
  return (
    <div className="flex flex-col gap-6" aria-hidden>
      <div className="grid grid-cols-1 gap-3 min-[420px]:grid-cols-2 sm:gap-4 lg:grid-cols-3 2xl:grid-cols-6">
        {Array.from({ length: 6 }, (_, i) => (
          <Skeleton key={i} className="h-[8.5rem] rounded-2xl" />
        ))}
      </div>
      <div className="grid gap-6 lg:grid-cols-2 xl:grid-cols-3">
        <Skeleton className="h-80 rounded-2xl" />
        <Skeleton className="h-80 rounded-2xl" />
        <Skeleton className="h-80 rounded-2xl lg:col-span-2 xl:col-span-1" />
      </div>
    </div>
  );
}
