import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { AuthCard } from "@/components/portal/auth-card";
import { SignInForm } from "@/components/portal/auth-forms";
import { SignInRoles } from "@/components/portal/sign-in-roles";
import { Skeleton } from "@/components/ui/skeleton";
import { getSessionUser } from "@/lib/auth";

export const metadata: Metadata = { title: "Sign in" };

export default function SignInPage({ searchParams }: PageProps<"/portal/sign-in">) {
  return (
    <AuthCard title="Welcome back" description="Sign in to manage your profile and resume.">
      <div className="flex flex-col gap-5">
        <SignInRoles current="candidate" />
        <Suspense fallback={<Skeleton className="h-72" />}>
          <SignIn searchParams={searchParams} />
        </Suspense>
      </div>
    </AuthCard>
  );
}

async function SignIn({ searchParams }: Pick<PageProps<"/portal/sign-in">, "searchParams">) {
  const sp = await searchParams;
  const rawNext = typeof sp.next === "string" ? sp.next : "";
  // Only same-site portal paths are allowed as a return target.
  const next = rawNext.startsWith("/portal/") ? rawNext : "/portal/dashboard";
  if (await getSessionUser().catch(() => null)) redirect(next);
  const notice = sp.error === "link" ? "That link couldn't sign you in here. If you've already confirmed your email, just sign in below." : null;
  return <SignInForm next={next} notice={notice} />;
}
