import { requireHrPage } from "@/lib/hr-auth";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { RunScreeningButton } from "@/components/ai/run-screening";
import { ScreeningHistoryTable } from "@/components/ai/screening-history-table";
import { ScreeningResultsPanel } from "@/components/ai/screening-results-panel";
import { BackLink } from "@/components/jobs/job-page-parts";
import { Card, CardHeader } from "@/components/ui/card";
import { SectionError } from "@/components/ui/section-error";
import { Skeleton } from "@/components/ui/skeleton";
import { isAiConfigured } from "@/lib/ai/gemini";
import { getScreening } from "@/lib/ai/queries";

export const metadata: Metadata = { title: "Screening result" };

export default function ScreeningResultPage({ params }: PageProps<"/hr/screening/[screeningId]">) {
  return (
    <div className="flex flex-col gap-6">
      <BackLink href="/hr/screening" label="AI Screening" />
      <Suspense fallback={<Skeleton className="h-[40rem] rounded-2xl" />}>
        <Result params={params} />
      </Suspense>
    </div>
  );
}

async function Result({ params }: Pick<PageProps<"/hr/screening/[screeningId]">, "params">) {
  await connection();
  await requireHrPage();
  const { screeningId } = await params;
  const data = await getScreening(screeningId).catch((err: unknown) => err as Error);
  if (data instanceof Error) {
    console.error(data);
    return <SectionError title="This screening could not be loaded" error={data} />;
  }
  if (!data) notFound();
  const { record, history } = data;

  return (
    <>
      <ScreeningResultsPanel s={record} />
      <Card as="section" aria-labelledby="attempts-title" className="overflow-hidden">
        <CardHeader
          title={<span id="attempts-title">Screening history for this candidate and job</span>}
          description="Previous results are preserved with the resume and job configuration they used."
          action={
            record.job_id ? (
              <RunScreeningButton candidateId={record.candidate_id} jobId={record.job_id} aiConfigured={isAiConfigured()} label="Re-run screening" variant="secondary" />
            ) : undefined
          }
          className="pb-4"
        />
        <ScreeningHistoryTable rows={history} caption="Screening attempts" hide={["candidate", "job"]} currentId={record.screening_id} />
      </Card>
    </>
  );
}
