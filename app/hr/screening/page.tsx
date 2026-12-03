import { requireHrPage } from "@/lib/hr-auth";
import { CircleAlert, CircleCheck, Hourglass, ListChecks, ScanSearch, SearchX } from "lucide-react";
import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import { AiAdvisoryNote } from "@/components/ai/ai-badges";
import { AiConfigAlert } from "@/components/ai/ai-config-alert";
import { RunScreeningForm } from "@/components/ai/run-screening";
import { ScreeningFilters } from "@/components/ai/screening-filters";
import { ScreeningHistoryTable } from "@/components/ai/screening-history-table";
import { Card, CardHeader } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { Pagination } from "@/components/ui/pagination";
import { SectionError } from "@/components/ui/section-error";
import { Skeleton } from "@/components/ui/skeleton";
import { StatCard } from "@/components/ui/stat-card";
import { isAiConfigured } from "@/lib/ai/gemini";
import { getAiSummary, listScreenableCandidates, listScreenableJobs, listScreenings, parseScreeningListParams } from "@/lib/ai/queries";

export const metadata: Metadata = { title: "AI Screening" };

export default function ScreeningPage({ searchParams }: PageProps<"/hr/screening">) {
  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        eyebrow="Recruitment"
        title="AI Screening"
        description="Evaluate candidates' parsed resumes against a job's requirements with explainable, weighted match scores."
      />
      <Suspense fallback={<Skeleton className="h-40 rounded-2xl" />}>
        <Overview />
      </Suspense>
      <Suspense fallback={<Skeleton className="h-[30rem] rounded-2xl" />}>
        <History searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function Overview() {
  await connection();
  await requireHrPage();
  const configured = isAiConfigured();
  const result = await Promise.all([getAiSummary(), listScreenableJobs(), listScreenableCandidates()]).catch((err: unknown) => err as Error);
  if (result instanceof Error) {
    console.error(result);
    return <SectionError title="AI screening data could not be loaded" error={result} />;
  }
  const [s, jobs, candidates] = result;
  return (
    <>
      {!configured && <AiConfigAlert />}
      <section aria-label="Screening statistics" className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        <StatCard label="Total screenings" value={s.screenings_total} icon={ListChecks} tone="ai" hint={`${s.candidates_screened} candidate${s.candidates_screened === 1 ? "" : "s"} screened`} />
        <StatCard label="Completed" value={s.screenings_completed} icon={CircleCheck} tone="success" href="/hr/screening?status=completed" />
        <StatCard label="Pending" value={s.screenings_pending} icon={Hourglass} tone="info" hint="Queued or processing" />
        <StatCard label="Failed" value={s.screenings_failed} icon={CircleAlert} tone="danger" href="/hr/screening?status=failed" />
      </section>
      <Card as="section" aria-labelledby="run-title">
        <CardHeader
          title={<span id="run-title">Run a screening</span>}
          description="Choose a job and a candidate whose primary resume has been parsed. Each run is saved as a new record."
        />
        <div className="flex flex-col gap-3 px-5 pt-4 pb-5 sm:px-6">
          <RunScreeningForm jobs={jobs} candidates={candidates} aiConfigured={configured} />
          <AiAdvisoryNote />
        </div>
      </Card>
    </>
  );
}

async function History({ searchParams }: { searchParams: PageProps<"/hr/screening">["searchParams"] }) {
  await connection();
  await requireHrPage();
  const params = parseScreeningListParams(await searchParams);
  const result = await Promise.all([listScreenings(params), listScreenableJobs()]).catch((err: unknown) => err as Error);
  if (result instanceof Error) {
    console.error(result);
    return <SectionError title="Screening history could not be loaded" error={result} />;
  }
  const [page, jobs] = result;
  const query: Record<string, string> = {};
  if (params.q) query.q = params.q;
  if (params.job) query.job = params.job;
  if (params.status !== "all") query.status = params.status;
  if (params.from) query.from = params.from;
  if (params.to) query.to = params.to;
  const filtered = Object.keys(query).length > 0;

  return (
    <Card as="section" aria-labelledby="history-title" className="overflow-hidden">
      <CardHeader title={<span id="history-title">Recent screening activity</span>} description="Every screening is kept; re-screening adds a new record." className="pb-4" />
      <ScreeningFilters jobs={jobs} />
      {page.rows.length === 0 ? (
        <div className="border-t border-line">
          {filtered ? (
            <EmptyState icon={<SearchX />} title="No screenings match these filters" description="Try a different candidate, job, status or date range." />
          ) : (
            <EmptyState icon={<ScanSearch />} title="No screenings yet" description="Parse a candidate's resume, then run a screening against a job." />
          )}
        </div>
      ) : (
        <ScreeningHistoryTable rows={page.rows} caption="Screening history" />
      )}
      <Pagination page={page.page} pageSize={page.pageSize} total={page.total} pathname="/hr/screening" params={query} noun="screenings" />
    </Card>
  );
}
