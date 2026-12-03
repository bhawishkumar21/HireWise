import { requireHrPage } from "@/lib/hr-auth";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { JobForm } from "@/components/jobs/job-form";
import { BackLink, JobFormSkeleton } from "@/components/jobs/job-page-parts";
import { Alert } from "@/components/ui/alert";
import { ButtonLink } from "@/components/ui/button";
import { PageHeader } from "@/components/ui/page-header";
import { SectionError } from "@/components/ui/section-error";
import { getJob, listDepartments } from "@/lib/queries/jobs";

export const metadata: Metadata = { title: "Edit job" };

export default function EditJobPage({ params }: PageProps<"/hr/jobs/[jobId]/edit">) {
  return (
    <div className="mx-auto flex max-w-4xl flex-col gap-6">
      <Suspense fallback={<JobFormSkeleton />}>
        <EditJob params={params} />
      </Suspense>
    </div>
  );
}

async function EditJob({ params }: Pick<PageProps<"/hr/jobs/[jobId]/edit">, "params">) {
  await connection();
  await requireHrPage();
  const { jobId } = await params;
  const result = await Promise.all([getJob(jobId), listDepartments()]).catch((err: unknown) => err as Error);
  if (result instanceof Error) {
    console.error(result);
    return (
      <>
        <BackLink href="/hr/jobs" label="All jobs" />
        <SectionError title="This job could not be loaded" error={result} />
      </>
    );
  }
  const [job, departments] = result;
  if (!job) notFound();

  return (
    <>
      <BackLink href={`/hr/jobs/${job.job_id}`} label="Back to job" />
      <PageHeader title="Edit job" description={job.title} />
      {job.status === "archived" ? (
        <Alert
          tone="warning"
          title="Archived jobs are read-only"
          action={
            <ButtonLink href={`/hr/jobs/${job.job_id}`} size="sm" variant="secondary">
              Go to job
            </ButtonLink>
          }
        >
          Restore this job as a draft from its page to edit it.
        </Alert>
      ) : (
        <JobForm mode="edit" departments={departments} job={job} />
      )}
    </>
  );
}
