import { FileSpreadsheet, FileText } from "lucide-react";
import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import { ReportFilters } from "@/components/analytics/report-filters";
import { REPORT_SHARED_PARAMS, REPORT_TABS } from "@/components/analytics/tabs";
import { SubTabs } from "@/components/layout/sub-tabs";
import { buttonStyles } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/page-header";
import { SectionError } from "@/components/ui/section-error";
import { Skeleton } from "@/components/ui/skeleton";
import { resolvePeriod } from "@/lib/analytics/period";
import { STATUS_META } from "@/lib/format";
import { requireHrPage } from "@/lib/hr-auth";
import { isUuid, oneOf, param } from "@/lib/list-params";
import { REPORTS } from "@/lib/reports/build";
import { getSupabaseAdmin } from "@/lib/supabase/admin";
import { APPLICATION_STATUSES } from "@/lib/types";

export const metadata: Metadata = { title: "Download reports" };

export default function DownloadsPage({ searchParams }: PageProps<"/hr/reports/downloads">) {
  return (
    <div className="flex flex-col gap-6">
      <PageHeader title="Reports & Analytics" description="How your hiring is going, from live HireWise data." />
      <SubTabs tabs={REPORT_TABS} label="Reports sections" keep={REPORT_SHARED_PARAMS} />
      <Suspense fallback={<Skeleton className="h-[30rem] rounded-2xl" />}>
        <Downloads searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function Downloads({ searchParams }: { searchParams: PageProps<"/hr/reports/downloads">["searchParams"] }) {
  await connection();
  await requireHrPage();
  const sp = await searchParams;
  const { data: jobs, error } = await getSupabaseAdmin().from("jobs").select("job_id, title").neq("status", "draft").order("title");
  if (error) {
    console.error(error);
    return <SectionError title="Jobs could not be loaded" error={new Error(error.message)} />;
  }
  const period = resolvePeriod(sp, "30d");
  const job = isUuid(param(sp, "job")) ? param(sp, "job") : null;
  const status = oneOf(param(sp, "status"), [...APPLICATION_STATUSES, "all"] as const, "all");

  const qs = (format: "csv" | "pdf", withStatus: boolean) => {
    const q = new URLSearchParams({ format });
    for (const k of ["period", "from", "to"]) if (param(sp, k)) q.set(k, param(sp, k));
    if (job) q.set("job", job);
    if (withStatus && status !== "all") q.set("status", status);
    return q.toString();
  };
  const jobTitle = job ? jobs.find((j) => j.job_id === job)?.title : null;

  return (
    <Card as="section" aria-label="Download reports" className="overflow-hidden">
      <div className="px-5 pt-4 pb-1 sm:px-6">
        <p className="text-sm text-fg-muted">Choose the period and job, then download a report. Files are made from live data at the moment you click.</p>
      </div>
      <div className="pt-3">
        <ReportFilters jobs={jobs as { job_id: string; title: string }[]} withStatus />
      </div>
      <p className="border-b border-line px-5 pb-3 text-xs text-fg-subtle sm:px-6">
        Using: <strong className="font-semibold text-fg">{period.label}</strong> · {jobTitle ?? "All jobs"}
        {status !== "all" && <> · Status {STATUS_META[status].label} (Candidate &amp; Application report only)</>}
      </p>
      <ul className="divide-y divide-line">
        {REPORTS.map((r) => (
          <li key={r.key} className="flex flex-col gap-3 px-5 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-6">
            <div className="min-w-0">
              <p className="font-semibold text-fg">{r.title}</p>
              <p className="text-sm text-fg-muted">{r.description}</p>
            </div>
            <div className="flex shrink-0 gap-2">
              <a href={`/api/reports/${r.key}?${qs("csv", r.key === "applications")}`} download className={buttonStyles({ variant: "secondary", size: "sm" })}>
                <FileSpreadsheet className="size-4" aria-hidden /> CSV
              </a>
              <a href={`/api/reports/${r.key}?${qs("pdf", r.key === "applications")}`} download className={buttonStyles({ variant: "secondary", size: "sm" })}>
                <FileText className="size-4" aria-hidden /> PDF
              </a>
            </div>
          </li>
        ))}
      </ul>
    </Card>
  );
}
