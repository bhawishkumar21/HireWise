import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { AuthCard } from "@/components/portal/auth-card";
import { SignInForm } from "@/components/portal/auth-forms";
import { SignInRoles } from "@/components/portal/sign-in-roles";
import { Skeleton } from "@/components/ui/skeleton";
import { getInterviewerSession } from "@/lib/interviews/interviewer";

export const metadata: Metadata = { title: "Interviewer sign in" };

export default function InterviewerSignInPage({ searchParams }: PageProps<"/interviewer-sign-in">) {
  return (
    <div className="flex min-h-dvh flex-col justify-center px-4 py-10">
      <AuthCard title="HireWise interviewer workspace" description="Sign in to see the interviews assigned to you and submit feedback.">
        <div className="flex flex-col gap-5">
          <SignInRoles current="interviewer" />
          <Suspense fallback={<Skeleton className="h-64" />}>
            <SignIn searchParams={searchParams} />
          </Suspense>
        </div>
      </AuthCard>
      <p className="mt-6 text-center text-sm text-fg-muted">
        HR team?{" "}
        <Link href="/hr-sign-in" className="font-semibold text-brand-ink hover:underline">
          Sign in to the HR workspace
        </Link>
      </p>
    </div>
  );
}

async function SignIn({ searchParams }: Pick<PageProps<"/interviewer-sign-in">, "searchParams">) {
  const sp = await searchParams;
  const raw = typeof sp.next === "string" ? sp.next : "";
  const next = raw === "/interviewer" || raw.startsWith("/interviewer/") ? raw : "/interviewer/interviews";
  const session = await getInterviewerSession().catch(() => null);
  if (session?.ok) redirect(next);
  const notice = session && !session.ok && session.reason === "denied" ? `${session.message} You can sign in with a different account below.` : null;
  return <SignInForm next={next} notice={notice} audience="interviewer" />;
}
