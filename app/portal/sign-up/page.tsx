import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { AuthCard } from "@/components/portal/auth-card";
import { SignUpForm } from "@/components/portal/auth-forms";
import { Skeleton } from "@/components/ui/skeleton";
import { getSessionUser } from "@/lib/auth";

export const metadata: Metadata = { title: "Create account" };

export default function SignUpPage() {
  return (
    <AuthCard title="Create your candidate account" description="Build your profile once and keep your resume up to date.">
      <Suspense fallback={<Skeleton className="h-80" />}>
        <SignUp />
      </Suspense>
    </AuthCard>
  );
}

async function SignUp() {
  if (await getSessionUser().catch(() => null)) redirect("/portal/dashboard");
  return <SignUpForm />;
}
