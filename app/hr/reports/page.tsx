import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense, type ReactNode } from "react";
import { ApplicationsChart, FunnelChart } from "@/components/analytics/charts";
import { ReportFilters } from "@/components/analytics/report-filters";
import { REPORT_SHARED_PARAMS, REPORT_TABS } from "@/components/analytics/tabs";
import { SubTabs } from "@/components/layout/sub-tabs";
import { Card, CardHeader } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/page-header";
import { SectionError } from "@/components/ui/section-error";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TBody, TD, TH, THead, TR } from "@/components/ui/table";
import { resolvePeriod } from "@/lib/analytics/period";
import {
  applicationsOverTime,
  buildFunnel,
  computeMetrics,
  filterApps,
  historyIndex,
  hrActivityCount,
  interviewOutcomes,
  jobPerformance,
  loadRawData,
} from "@/lib/analytics/queries";
import { requireHrPage } from "@/lib/hr-auth";
import { isUuid, param } from "@/lib/list-params";

export const metadata: Metadata = { title: "Reports & Analytics" };


const pct = (v: number | null) => (v === null ? "–" : `${Math.round(v * 100)}%`);

export default function AnalyticsPage({ searchParams }: PageProps<"/hr/reports">) {
  return (
    <div className="flex flex-col gap-6">
      <PageHeader title="Reports & Analytics" description="How your hiring is going, from live HireWise data." />
      <SubTabs tabs={REPORT_TABS} label="Reports sections" keep={REPORT_SHARED_PARAMS} />
      <Suspense fallback={<Skeleton className="h-[40rem] rounded-2xl" />}>
        <Analytics searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function Analytics({ searchParams }: { searchParams: PageProps<"/hr/reports">["searchParams"] }) {
  await connection();
  await requireHrPage();
  const sp = await searchParams;
  const period = resolvePeriod(sp, "30d");
  const job = isUuid(param(sp, "job")) ? param(sp, "job") : null;
  const raw = await loadRawData().catch((err: unknown) => err as Error);
  if (raw instanceof Error) {
    console.error(raw);
    return <SectionError title="Analytics could not be loaded" error={raw} />;
  }
  const f = { period, job };
  const m = computeMetrics(raw, f);
  const { cohort } = filterApps(raw, f);
  const funnel = buildFunnel(cohort, historyIndex(raw.history));
  const series = applicationsOverTime(cohort, period);
  const perJob = jobPerformance(raw, f);
  const io = interviewOutcomes(raw, f);
  const activity = hrActivityCount(raw, f);
  const jobs = raw.jobs.filter((j) => j.status !== "draft").map((j) => ({ job_id: j.job_id, title: j.title }));

  return (
    <div className="flex flex-col gap-6">
      <Card className="overflow-hidden pt-4">
        <ReportFilters jobs={jobs} />
      </Card>

      <Card as="section" aria-labelledby="numbers-title">
        <CardHeader title={<span id="numbers-title">Key numbers</span>} description={`${period.label}${job ? ` · ${raw.jobs.find((j) => j.job_id === job)?.title ?? ""}` : ""}`} />
        <dl className="grid grid-cols-2 gap-px overflow-hidden border-t border-line bg-line sm:grid-cols-3 lg:grid-cols-5">
          <Metric label="Total jobs" value={m.totalJobs} hint="Not archived · now" />
          <Metric label="Active jobs" value={m.activeJobs} hint="Published · now" />
          <Metric label="Closed jobs" value={m.closedJobs} hint="Now" />
          <Metric label="Total applicants" value={m.applicants} hint="People who applied" />
          <Metric label="Applications received" value={m.applications} hint="Application records" />
          <Metric label="Shortlisted" value={m.shortlisted} hint="Moved to Shortlisted" />
          <Metric label="Rejected" value={m.rejected} hint="Moved to Rejected" />
          <Metric label="Selected" value={m.selected} hint="Moved to Selected" />
          <Metric label="Upcoming interviews" value={m.upcomingInterviews} hint="Scheduled · now" />
          <Metric label="Completed interviews" value={m.completedInterviews} hint="Completed in period" />
        </dl>
        <p className="px-5 py-3 text-xs text-fg-subtle sm:px-6">
          Applicants counts people; applications counts records — one person can apply to several jobs. Selection rate for this period:{" "}
          <strong className="font-semibold text-fg">{pct(m.selectionRate)}</strong> of applications received are now selected.
        </p>
      </Card>

      <div className="grid items-start gap-6 xl:grid-cols-2">
        <Card as="section" aria-labelledby="funnel-title">
          <CardHeader title={<span id="funnel-title">Hiring funnel</span>} description="Applications received in this period and how far each one has got." />
          <div className="px-5 pt-2 pb-5 sm:px-6">
            <FunnelChart stages={funnel.stages} rejected={funnel.rejected} received={cohort.length} />
          </div>
        </Card>
        <Card as="section" aria-labelledby="time-title">
          <CardHeader title={<span id="time-title">Applications over time</span>} description="When applications arrived." />
          <div className="px-5 pt-2 pb-5 sm:px-6">
            <ApplicationsChart buckets={series.buckets} unit={series.unit} />
          </div>
        </Card>
      </div>

      <Card as="section" aria-labelledby="jobs-title" className="overflow-hidden">
        <CardHeader title={<span id="jobs-title">Hiring by job</span>} description="Applications received in this period, and how far they got." />
        {perJob.length === 0 ? (
          <p className="px-5 pb-5 text-sm text-fg-muted sm:px-6">No jobs to show.</p>
        ) : (
          <Table caption="Hiring by job">
            <THead>
              <tr>
                <TH>Job</TH>
                <TH className="text-right">Applications</TH>
                <TH className="text-right">Shortlisted</TH>
                <TH className="text-right">Interviewed</TH>
                <TH className="text-right">Selected</TH>
                <TH className="text-right">Rejected</TH>
                <TH className="text-right">Selection rate</TH>
                <TH className="text-right">Avg AI score</TH>
              </tr>
            </THead>
            <TBody>
              {perJob.map((r) => (
                <TR key={r.job_id}>
                  <TD className="min-w-[12rem]">
                    <Link href={`/hr/jobs/${r.job_id}`} className="font-semibold text-fg hover:text-brand-ink hover:underline">
                      {r.title}
                    </Link>
                    <p className="text-xs text-fg-subtle capitalize">
                      {r.department} · {r.status}
                    </p>
                  </TD>
                  <Num v={r.applications} />
                  <Num v={r.shortlisted} />
                  <Num v={r.interviewed} />
                  <Num v={r.selected} />
                  <Num v={r.rejected} />
                  <TD className="text-right tabular-nums">{pct(r.selectionRate)}</TD>
                  <TD className="text-right tabular-nums">{r.avgScore === null ? <span className="text-xs text-fg-subtle">–</span> : `${Math.round(r.avgScore)}%`}</TD>
                </TR>
              ))}
            </TBody>
          </Table>
        )}
      </Card>

      <div className="grid items-start gap-6 lg:grid-cols-2">
        <Card as="section" aria-labelledby="io-title">
          <CardHeader title={<span id="io-title">Interview outcomes</span>} description="Interviews dated in this period." />
          <dl className="divide-y divide-line px-5 pb-3 text-sm sm:px-6">
            <Row label="Interviews">{io.scheduled}</Row>
            <Row label="Completed">{io.completed}</Row>
            <Row label="Cancelled">{io.cancelled}</Row>
            <Row label="Rescheduled at least once">{io.rescheduled}</Row>
            <Row label="Interviewed, then selected">{io.afterInterview.selected}</Row>
            <Row label="Interviewed, then rejected">{io.afterInterview.rejected}</Row>
            <Row label="Interviewed, awaiting decision">{io.afterInterview.awaiting}</Row>
          </dl>
        </Card>
        <Card as="section" aria-labelledby="act-title">
          <CardHeader
            title={<span id="act-title">Recruitment activity</span>}
            description="Stage changes HR made in this period."
            action={
              <Link href="/hr/logs/activity" className="text-xs font-semibold whitespace-nowrap text-brand-ink hover:underline">
                Activity log
              </Link>
            }
          />
          <div className="px-5 pb-5 sm:px-6">
            <p className="text-3xl font-bold tracking-tight text-fg tabular-nums">{activity.toLocaleString("en")}</p>
            <p className="mt-1 text-sm text-fg-muted">candidate moves between pipeline stages (shortlisting, interviews, decisions and others).</p>
          </div>
        </Card>
      </div>
    </div>
  );
}

function Metric({ label, value, hint }: { label: string; value: number; hint: string }) {
  return (
    <div className="bg-surface px-5 py-4">
      <dt className="text-[0.8125rem] font-semibold text-fg-muted">{label}</dt>
      <dd className="mt-1 text-2xl font-bold tracking-tight text-fg tabular-nums">{value.toLocaleString("en")}</dd>
      <dd className="mt-0.5 text-xs text-fg-subtle">{hint}</dd>
    </div>
  );
}

function Num({ v }: { v: number }) {
  return <TD className="text-right tabular-nums">{v.toLocaleString("en")}</TD>;
}

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-3 py-2.5">
      <dt className="text-fg-muted">{label}</dt>
      <dd className="font-semibold text-fg tabular-nums">{children}</dd>
    </div>
  );
}
