import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import { DashboardView } from "@/components/dashboard/dashboard-view";
import { Alert } from "@/components/ui/alert";
import { Skeleton } from "@/components/ui/skeleton";
import { PageHeader } from "@/components/ui/page-header";
import { getDashboardData } from "@/lib/queries/dashboard";

export const metadata: Metadata = { title: "Dashboard" };

export default function DashboardPage({ searchParams }: PageProps<"/hr/dashboard">) {
  return (
    <div className="flex flex-col gap-8">
      <PageHeader
        title="Recruitment dashboard"
        description="Review AI-screened applicants, make decisions and book interviews."
      />
      <Suspense fallback={<DashboardSkeleton />}>
        <DashboardLoader searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function DashboardLoader({ searchParams }: Pick<PageProps<"/hr/dashboard">, "searchParams">) {
  await connection();
  const params = await searchParams;
  // Blind screening is ON unless explicitly turned off (?blind=0).
  const blind = params.blind !== "0";

  const data = await getDashboardData(blind).catch((err: unknown) => {
    console.error(err);
    return null;
  });
  if (data) return <DashboardView data={data} />;
  return (
    <Alert tone="danger" title="Dashboard data could not be loaded">
      Check your Supabase environment variables and that <code className="font-mono">supabase/schema.sql</code> has been applied.
    </Alert>
  );
}

function DashboardSkeleton() {
  return (
    <div className="flex flex-col gap-6" aria-hidden>
      <div className="grid gap-4 md:grid-cols-3">
        {[0, 1, 2].map((i) => (
          <Skeleton key={i} className="h-64 rounded-2xl" />
        ))}
      </div>
      <Skeleton className="h-14 rounded-2xl" />
      <div className="grid gap-4 lg:grid-cols-2">
        {[0, 1].map((i) => (
          <Skeleton key={i} className="h-56 rounded-2xl" />
        ))}
      </div>
    </div>
  );
}
