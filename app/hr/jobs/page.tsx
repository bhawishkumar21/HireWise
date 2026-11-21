import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import { JobForm } from "@/components/jobs/job-form";
import { JobList } from "@/components/jobs/job-list";
import { Alert } from "@/components/ui/alert";
import { PageHeader } from "@/components/ui/page-header";
import { Skeleton } from "@/components/ui/skeleton";
import { listDepartments, listJobs } from "@/lib/queries/jobs";

export const metadata: Metadata = { title: "Jobs" };

export default function JobsPage() {
  return (
    <div className="flex flex-col gap-8">
      <PageHeader
        title="Jobs & screening criteria"
        description="Publish positions, set the AI pass threshold and weight the skills that matter."
      />
      <Suspense
        fallback={
          <div className="flex flex-col gap-6" aria-hidden>
            <Skeleton className="h-72 rounded-2xl" />
            <Skeleton className="h-[36rem] rounded-2xl" />
          </div>
        }
      >
        <JobsLoader />
      </Suspense>
    </div>
  );
}

async function JobsLoader() {
  await connection();
  const result = await Promise.all([listDepartments(), listJobs("all")]).catch((err: unknown) => {
    console.error(err);
    return null;
  });
  if (result) {
    const [departments, jobs] = result;
    return (
      <div className="flex flex-col gap-6">
        <JobList jobs={jobs} />
        <JobForm departments={departments} />
      </div>
    );
  }
  return (
    <Alert tone="danger" title="Jobs could not be loaded">
      Check your Supabase environment variables and that <code className="font-mono">supabase/schema.sql</code> has been applied.
    </Alert>
  );
}
