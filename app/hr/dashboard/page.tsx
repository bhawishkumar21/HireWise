import { BriefcaseBusiness, CalendarCheck, CalendarPlus, ChevronRight, Plus, SquareKanban, UserCheck, Users } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { UpcomingInterviewsCard } from "@/components/interviews/interview-lists";
import { ButtonLink } from "@/components/ui/button";
import { Card, CardHeader } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/page-header";
import { SectionError } from "@/components/ui/section-error";
import { Skeleton } from "@/components/ui/skeleton";
import { StatCard } from "@/components/ui/stat-card";
import { requireHrPage } from "@/lib/hr-auth";
import { listUpcomingInterviews } from "@/lib/interviews/queries";
import { getHomeStats } from "@/lib/queries/hr-overview";

export const metadata: Metadata = { title: "Dashboard" };

/** The hiring process in order, each step linking to where it happens. */
const STEPS = [
  { title: "Create or manage jobs", text: "Publish an opening so candidates can apply.", href: "/hr/jobs" },
  { title: "View applicants", text: "See everyone who applied, by job.", href: "/hr/candidates" },
  { title: "Review CVs and screening results", text: "Open a candidate to read their CV and AI match score.", href: "/hr/candidates" },
  { title: "Move candidates through the pipeline", text: "Drag a candidate to the next stage. Shortlisting, selecting or rejecting emails them.", href: "/hr/pipeline" },
  { title: "Schedule interviews", text: "Book interviews for shortlisted candidates.", href: "/hr/interviews" },
  { title: "Make final hiring decisions", text: "Select or reject candidates after their interviews.", href: "/hr/decisions" },
];

export default function DashboardPage() {
  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Dashboard"
        description="Your hiring at a glance."
        actions={
          <>
            <ButtonLink href="/hr/candidates" variant="secondary">
              <Users className="size-4" aria-hidden /> View candidates
            </ButtonLink>
            <ButtonLink href="/hr/pipeline" variant="secondary">
              <SquareKanban className="size-4" aria-hidden /> Open pipeline
            </ButtonLink>
            <ButtonLink href="/hr/interviews" variant="secondary">
              <CalendarPlus className="size-4" aria-hidden /> View interviews
            </ButtonLink>
            <ButtonLink href="/hr/jobs/new">
              <Plus className="size-4" aria-hidden /> Create job
            </ButtonLink>
          </>
        }
      />

      <Suspense fallback={<StatsSkeleton />}>
        <Stats />
      </Suspense>

      <div className="grid items-start gap-6 xl:grid-cols-[1.2fr_1fr]">
        <Card as="section" aria-labelledby="workflow-title">
          <CardHeader title={<span id="workflow-title">How hiring works</span>} description="Follow these steps from opening a job to hiring." />
          <ol className="flex flex-col p-3">
            {STEPS.map((s, i) => (
              <li key={s.title}>
                <Link href={s.href} className="group flex items-center gap-3 rounded-xl px-2.5 py-2.5 transition-colors hover:bg-subtle">
                  <span className="inline-flex size-8 shrink-0 items-center justify-center rounded-full border border-brand/20 bg-brand-soft text-sm font-bold text-brand-ink tabular-nums">
                    {i + 1}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-semibold text-fg">{s.title}</span>
                    <span className="block text-xs text-fg-subtle">{s.text}</span>
                  </span>
                  <ChevronRight className="size-4 shrink-0 text-fg-subtle transition-transform group-hover:translate-x-0.5" aria-hidden />
                </Link>
              </li>
            ))}
          </ol>
        </Card>

        <Suspense fallback={<Skeleton className="h-80 rounded-2xl" />}>
          <Upcoming />
        </Suspense>
      </div>
    </div>
  );
}

async function Stats() {
  await connection();
  await requireHrPage();
  const s = await getHomeStats().catch((err: unknown) => err as Error);
  if (s instanceof Error) {
    console.error(s);
    return <SectionError title="Dashboard numbers could not be loaded" error={s} />;
  }
  return (
    <section aria-label="Overview" className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
      <StatCard label="Active jobs" value={s.activeJobs} icon={BriefcaseBusiness} tone="success" hint="Open for applications" href="/hr/jobs?status=published" />
      <StatCard label="Total applicants" value={s.applicants} icon={Users} tone="info" hint="People who applied" href="/hr/candidates" />
      <StatCard label="Upcoming interviews" value={s.upcomingInterviews} icon={CalendarCheck} tone="warning" hint="Scheduled, not yet held" href="/hr/interviews" />
      <StatCard label="Selected candidates" value={s.selected} icon={UserCheck} tone="ai" hint="Offered the job" href="/hr/decisions" />
    </section>
  );
}

async function Upcoming() {
  await connection();
  await requireHrPage();
  const rows = await listUpcomingInterviews(5).catch((err: unknown) => err as Error);
  if (rows instanceof Error) {
    console.error(rows);
    return <SectionError title="Upcoming interviews could not be loaded" error={rows} />;
  }
  return (
    <UpcomingInterviewsCard
      rows={rows}
      action={
        <Link href="/hr/interviews" className="text-xs font-semibold whitespace-nowrap text-brand-ink hover:underline">
          All interviews
        </Link>
      }
    />
  );
}

function StatsSkeleton() {
  return (
    <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4" aria-hidden>
      {[0, 1, 2, 3].map((i) => (
        <Skeleton key={i} className="h-[8.5rem] rounded-2xl" />
      ))}
    </div>
  );
}
