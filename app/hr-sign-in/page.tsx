import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { AuthCard } from "@/components/portal/auth-card";
import { SignInForm } from "@/components/portal/auth-forms";
import { SignInRoles } from "@/components/portal/sign-in-roles";
import { Skeleton } from "@/components/ui/skeleton";
import { getHrActor } from "@/lib/hr-auth";

export const metadata: Metadata = { title: "HR sign in" };

export default function HrSignInPage({ searchParams }: PageProps<"/hr-sign-in">) {
  return (
    <div className="flex min-h-dvh flex-col justify-center px-4 py-10">
      <AuthCard title="HireWise HR workspace" description="Sign in with your HR or admin account.">
        <div className="flex flex-col gap-5">
          <SignInRoles current="hr" />
          <Suspense fallback={<Skeleton className="h-64" />}>
            <SignIn searchParams={searchParams} />
          </Suspense>
        </div>
      </AuthCard>
      <p className="mt-6 text-center text-sm text-fg-muted">
        Looking for jobs?{" "}
        <Link href="/portal/jobs" className="font-semibold text-brand-ink hover:underline">
          Go to the careers portal
        </Link>
      </p>
    </div>
  );
}

async function SignIn({ searchParams }: Pick<PageProps<"/hr-sign-in">, "searchParams">) {
  const sp = await searchParams;
  const raw = typeof sp.next === "string" ? sp.next : "";
  const next = raw === "/hr" || raw.startsWith("/hr/") ? raw : "/hr/dashboard";
  if (await getHrActor().catch(() => null)) redirect(next);
  const notice =
    sp.error === "forbidden"
      ? "The account you're signed in with doesn't have HR access. Sign in with an HR or admin account."
      : null;
  return <SignInForm next={next} notice={notice} audience="hr" />;
}
