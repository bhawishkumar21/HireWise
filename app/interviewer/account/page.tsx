import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import { SetPasswordForm } from "@/components/interviews/set-password-form";
import { Alert } from "@/components/ui/alert";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/page-header";
import { Skeleton } from "@/components/ui/skeleton";
import { ACCOUNT_PATH, requireInterviewerPage } from "@/lib/interviews/interviewer";

export const metadata: Metadata = { title: "Account" };

export default function InterviewerAccountPage() {
  return (
    <div className="flex flex-col gap-6">
      <PageHeader title="Account" description="Your interviewer login." />
      <Suspense fallback={<Skeleton className="h-72 rounded-2xl" />}>
        <Content />
      </Suspense>
    </div>
  );
}

async function Content() {
  await connection();
  const auth = await requireInterviewerPage(ACCOUNT_PATH);
  if ("error" in auth) return <Alert tone="warning" title="No interviewer access">{auth.error}</Alert>;
  const { session } = auth;
  return (
    <>
      {session.needsPassword && (
        <Alert tone="info" title={`Welcome to HireWise, ${session.name.split(/\s+/)[0] || "there"}`}>
          Your HR team invited you as an interviewer. Choose a password to finish setting up your account — you&apos;ll use it with <strong className="text-fg">{session.email}</strong> to sign in.
        </Alert>
      )}
      <Card as="section" aria-labelledby="pw-title">
        <CardHeader
          title={<span id="pw-title">{session.needsPassword ? "Set your password" : "Change password"}</span>}
          description={`Signed in as ${session.name} · ${session.email}`}
        />
        <CardBody>
          <SetPasswordForm firstTime={session.needsPassword} />
        </CardBody>
      </Card>
    </>
  );
}
