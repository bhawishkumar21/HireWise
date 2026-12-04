import { requireHrPage } from "@/lib/hr-auth";
import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import { JobForm } from "@/components/jobs/job-form";
import { BackLink, JobFormSkeleton } from "@/components/jobs/job-page-parts";
import { PageHeader } from "@/components/ui/page-header";
import { SectionError } from "@/components/ui/section-error";
import { listDepartments } from "@/lib/queries/jobs";
import { getAppSettings } from "@/lib/settings";

export const metadata: Metadata = { title: "Create job" };

export default function NewJobPage() {
  return (
    <div className="mx-auto flex max-w-4xl flex-col gap-6">
      <BackLink href="/hr/jobs" label="Jobs" />
      <PageHeader title="Create a new job" description="Fill in the details below. Save it as a draft or publish it straight away." />
      <Suspense fallback={<JobFormSkeleton />}>
        <NewJobForm />
      </Suspense>
    </div>
  );
}

async function NewJobForm() {
  await connection();
  await requireHrPage();
  const [departments, settings] = await Promise.all([listDepartments().catch((err: unknown) => err as Error), getAppSettings()]);
  if (departments instanceof Error) {
    console.error(departments);
    return <SectionError title="The job form could not be loaded" error={departments} />;
  }
  return <JobForm mode="create" departments={departments} defaultPassScore={settings.default_min_passing_score} />;
}
