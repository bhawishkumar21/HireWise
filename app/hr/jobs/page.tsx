import { requireHrPage } from "@/lib/hr-auth";
import { BriefcaseBusiness, Plus, SearchX } from "lucide-react";
import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import { JobFilters } from "@/components/jobs/job-filters";
import { JobStats } from "@/components/jobs/job-stats";
import { JobsTable } from "@/components/jobs/jobs-table";
import { ButtonLink } from "@/components/ui/button";
import { Card, CardHeader } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { Pagination } from "@/components/ui/pagination";
import { SectionError } from "@/components/ui/section-error";
import { Skeleton } from "@/components/ui/skeleton";
import { getJobFilterOptions, getJobStats, listJobsPage, parseJobListParams } from "@/lib/queries/jobs";

export const metadata: Metadata = { title: "Job management" };

export default function JobsPage({ searchParams }: PageProps<"/hr/jobs">) {
  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Job Management"
        description="Create, publish and manage job openings and their screening criteria."
        actions={
          <ButtonLink href="/hr/jobs/new">
            <Plus className="size-4" aria-hidden /> Create new job
          </ButtonLink>
        }
      />

      <Suspense
        fallback={
          <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4" aria-hidden>
            {[0, 1, 2, 3].map((i) => (
              <Skeleton key={i} className="h-[8.5rem] rounded-2xl" />
            ))}
          </div>
        }
      >
        <StatsSection />
      </Suspense>

      <Suspense fallback={<Skeleton className="h-[32rem] rounded-2xl" />}>
        <JobsListSection searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function StatsSection() {
  await connection();
  await requireHrPage();
  const stats = await getJobStats().catch((err: unknown) => err as Error);
  if (stats instanceof Error) {
    console.error(stats);
    return <SectionError title="Job statistics could not be loaded" error={stats} />;
  }
  return <JobStats stats={stats} />;
}

async function JobsListSection({ searchParams }: { searchParams: PageProps<"/hr/jobs">["searchParams"] }) {
  await connection();
  await requireHrPage();
  const params = parseJobListParams(await searchParams);
  const result = await Promise.all([listJobsPage(params), getJobFilterOptions()]).catch((err: unknown) => err as Error);
  if (result instanceof Error) {
    console.error(result);
    return <SectionError title="Jobs could not be loaded" error={result} />;
  }
  const [page, options] = result;

  const query: Record<string, string> = {};
  if (params.q) query.q = params.q;
  if (params.status !== "all") query.status = params.status;
  if (params.department) query.department = String(params.department);
  if (params.type !== "all") query.type = params.type;
  if (params.location) query.location = params.location;
  if (params.sort !== "newest") query.sort = params.sort;
  const filtered = Object.keys(query).some((k) => k !== "sort");

  return (
    <Card as="section" aria-labelledby="all-jobs-title" className="overflow-hidden">
      <CardHeader title={<span id="all-jobs-title">All jobs</span>} description="Search, filter and sort your job openings" className="pb-4" />
      <JobFilters options={options} />
      {page.rows.length === 0 ? (
        <div className="border-t border-line">
          {filtered ? (
            <EmptyState icon={<SearchX />} title="No jobs match these filters" description="Try a different search term or clear the filters." />
          ) : (
            <EmptyState
              icon={<BriefcaseBusiness />}
              title="No jobs yet"
              description="Create your first job opening. You can save it as a draft and publish it when ready."
              action={
                <ButtonLink href="/hr/jobs/new" size="sm">
                  <Plus className="size-4" aria-hidden /> Create new job
                </ButtonLink>
              }
            />
          )}
        </div>
      ) : (
        <JobsTable jobs={page.rows} caption="All jobs" />
      )}
      <Pagination page={page.page} pageSize={page.pageSize} total={page.total} pathname="/hr/jobs" params={query} noun="jobs" />
    </Card>
  );
}
