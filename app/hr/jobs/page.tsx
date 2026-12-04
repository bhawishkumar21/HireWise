import { requireHrPage } from "@/lib/hr-auth";
import { BriefcaseBusiness, Plus, SearchX } from "lucide-react";
import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import { JobFilters } from "@/components/jobs/job-filters";
import { JobsTable } from "@/components/jobs/jobs-table";
import { ButtonLink } from "@/components/ui/button";
import { Card, CardHeader } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { Pagination } from "@/components/ui/pagination";
import { SectionError } from "@/components/ui/section-error";
import { Skeleton } from "@/components/ui/skeleton";
import { getJobFilterOptions, listJobsPage, parseJobListParams } from "@/lib/queries/jobs";

export const metadata: Metadata = { title: "Jobs" };

export default function JobsPage({ searchParams }: PageProps<"/hr/jobs">) {
  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Jobs"
        description="Create job openings, publish them for candidates, and close them when you're done hiring."
        actions={
          <ButtonLink href="/hr/jobs/new">
            <Plus className="size-4" aria-hidden /> Create job
          </ButtonLink>
        }
      />

      <Suspense fallback={<Skeleton className="h-[32rem] rounded-2xl" />}>
        <JobsListSection searchParams={searchParams} />
      </Suspense>
    </div>
  );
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
      <CardHeader title={<span id="all-jobs-title">All jobs</span>} description="Click a job to see its details. Click the applicant count to see who applied." className="pb-4" />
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
                  <Plus className="size-4" aria-hidden /> Create job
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
