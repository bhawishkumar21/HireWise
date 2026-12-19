import { CalendarPlus } from "lucide-react";
import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import { InterviewerManager } from "@/components/interviews/interviewer-manager";
import { InterviewsTabs } from "@/components/interviews/interviews-tabs";
import { Alert } from "@/components/ui/alert";
import { ButtonLink } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/page-header";
import { SectionError } from "@/components/ui/section-error";
import { Skeleton } from "@/components/ui/skeleton";
import { requireHrPage } from "@/lib/hr-auth";
import { listInterviewers } from "@/lib/interviews/queries";
import { listDepartments } from "@/lib/queries/jobs";

export const metadata: Metadata = { title: "Interviewers" };

export default function InterviewersPage() {
  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        eyebrow="Hiring"
        title="Interviewers"
        description="People who can be assigned to interviews. Each interviewer sees only their own assignments and submits feedback from the interviewer workspace."
        actions={
          <ButtonLink href="/hr/interviews/new" variant="secondary">
            <CalendarPlus className="size-4" aria-hidden /> Schedule interview
          </ButtonLink>
        }
      />
      <InterviewsTabs />
      <Alert tone="info" title="Interviewer logins">
        Use <strong className="text-fg">Invite</strong> to e-mail an interviewer a link that lets them choose their own password; afterwards they sign in at{" "}
        <strong className="text-fg">/interviewer-sign-in</strong>. Deactivating an interviewer removes their access on their next request. Interviewers can&apos;t manage jobs, see
        unrelated candidates, change pipeline stages, read HR notes or make hiring decisions.
      </Alert>
      <Card as="section" aria-label="Interviewers" className="overflow-hidden pb-2">
        <Suspense fallback={<Skeleton className="m-5 h-72 rounded-xl" />}>
          <List />
        </Suspense>
      </Card>
    </div>
  );
}

async function List() {
  await connection();
  await requireHrPage();
  const data = await Promise.all([listInterviewers(), listDepartments()]).catch((err: unknown) => err as Error);
  if (data instanceof Error) {
    console.error(data);
    return <SectionError title="Interviewers could not be loaded" error={data} className="m-5" />;
  }
  const [rows, departments] = data;
  return <InterviewerManager rows={rows} departments={departments} />;
}
