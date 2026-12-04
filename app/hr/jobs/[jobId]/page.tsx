import { requireHrPage } from "@/lib/hr-auth";
import { Globe, Lock, Users } from "lucide-react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { JobActions } from "@/components/jobs/job-actions";
import { JobContent, JobFacts } from "@/components/jobs/job-details";
import { BackLink, JobDetailsSkeleton } from "@/components/jobs/job-page-parts";
import { JobStatusBadge } from "@/components/jobs/job-status-badge";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { ButtonLink } from "@/components/ui/button";
import { SectionError } from "@/components/ui/section-error";
import { JOB_STATUS_META, VISIBILITY_META, WORKPLACE_LABEL } from "@/lib/labels";
import { getJob } from "@/lib/queries/jobs";
import { JobScreeningPanel } from "@/components/ai/job-screening-panel";
import { Skeleton } from "@/components/ui/skeleton";
import { isAiConfigured } from "@/lib/ai/gemini";
import { getJobRoster, listScreenableCandidates } from "@/lib/ai/queries";

export const metadata: Metadata = { title: "Job details" };

export default function JobDetailsPage({ params }: PageProps<"/hr/jobs/[jobId]">) {
  return (
    <Suspense fallback={<JobDetailsSkeleton />}>
      <JobDetails params={params} />
    </Suspense>
  );
}

async function JobDetails({ params }: Pick<PageProps<"/hr/jobs/[jobId]">, "params">) {
  await connection();
  await requireHrPage();
  const { jobId } = await params;
  const job = await getJob(jobId).catch((err: unknown) => err as Error);
  if (job instanceof Error) {
    console.error(job);
    return (
      <div className="flex flex-col gap-6">
        <BackLink href="/hr/jobs" label="Jobs" />
        <SectionError title="This job could not be loaded" error={job} />
      </div>
    );
  }
  if (!job) notFound();

  return (
    <div className="flex flex-col gap-6">
      <BackLink href="/hr/jobs" label="Jobs" />

      <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <JobStatusBadge status={job.status} size="md" />
            <Badge size="md" icon={job.visibility === "public" ? <Globe className="size-3" aria-hidden /> : <Lock className="size-3" aria-hidden />}>
              {VISIBILITY_META[job.visibility].label}
            </Badge>
          </div>
          <h1 className="mt-3 text-2xl font-bold tracking-tight text-fg sm:text-[1.75rem]">{job.title}</h1>
          <p className="mt-1 text-sm text-fg-muted">
            {job.department_name} · {job.employment_type} · {WORKPLACE_LABEL[job.workplace_type]} · {job.location}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <ButtonLink href={`/hr/candidates?job=${job.job_id}`} variant="secondary">
            <Users className="size-4" aria-hidden /> View applicants ({job.application_count})
          </ButtonLink>
          <JobActions jobId={job.job_id} title={job.title} status={job.status} applicationCount={job.application_count} />
        </div>
      </div>

      {job.status !== "published" && (
        <Alert tone={job.status === "archived" ? "warning" : "info"} title={`${JOB_STATUS_META[job.status].label} job`}>
          {job.status === "draft" && "Candidates can't see or apply to this job until you publish it."}
          {job.status === "closed" && "This job no longer accepts applications. Reopen it to accept new ones."}
          {job.status === "archived" && "Archived jobs are read-only. Restore it as a draft to make changes."}
        </Alert>
      )}

      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <JobContent job={job} />
        <JobFacts job={job} />
      </div>

      <Suspense fallback={<Skeleton className="h-64 rounded-2xl" />}>
        <ScreeningSection jobId={job.job_id} />
      </Suspense>
    </div>
  );
}

/** Phase 4: applicants + AI screening for this job. Loads independently. */
async function ScreeningSection({ jobId }: { jobId: string }) {
  const result = await Promise.all([getJobRoster(jobId), listScreenableCandidates()]).catch((err: unknown) => err as Error);
  if (result instanceof Error) {
    console.error(result);
    return <SectionError title="Candidates and screenings could not be loaded" error={result} />;
  }
  const [roster, candidates] = result;
  return <JobScreeningPanel jobId={jobId} roster={roster} candidates={candidates} aiConfigured={isAiConfigured()} />;
}
