import { CalendarPlus } from "lucide-react";
import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import { CalendarToolbar } from "@/components/interviews/calendar-toolbar";
import { CalendarFilters } from "@/components/interviews/interview-filters";
import { InterviewCalendar } from "@/components/interviews/interview-calendar";
import { InterviewsTabs } from "@/components/interviews/interviews-tabs";
import { ButtonLink } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/page-header";
import { SectionError } from "@/components/ui/section-error";
import { Skeleton } from "@/components/ui/skeleton";
import { requireHrPage } from "@/lib/hr-auth";
import { calendarRange, listCalendarInterviews, listInterviewFilterOptions, parseCalendarParams, type CalendarParams } from "@/lib/interviews/queries";
import { addDays, formatDayLabel, ORG_TIMEZONE, todayKey } from "@/lib/interviews/time";

export const metadata: Metadata = { title: "Interview calendar" };

type SP = PageProps<"/hr/interviews/calendar">["searchParams"];

export default function CalendarPage({ searchParams }: PageProps<"/hr/interviews/calendar">) {
  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        eyebrow="Hiring"
        title="Interview calendar"
        description={`All interviews by day. Dates and times are shown in ${ORG_TIMEZONE.replace(/_/g, " ")}; each interview keeps the zone it was scheduled in.`}
        actions={
          <ButtonLink href="/hr/interviews/new">
            <CalendarPlus className="size-4" aria-hidden /> Schedule interview
          </ButtonLink>
        }
      />
      <InterviewsTabs />
      <Card className="overflow-hidden pt-4">
        <Suspense fallback={<Skeleton className="mx-5 mb-4 h-9 rounded-lg sm:mx-6" />}>
          <Filters />
        </Suspense>
      </Card>
      <Card as="section" aria-label="Calendar" className="overflow-hidden">
        <Suspense fallback={<Skeleton className="m-5 h-[34rem] rounded-xl" />}>
          <Calendar searchParams={searchParams} />
        </Suspense>
      </Card>
      <Legend />
    </div>
  );
}

async function Filters() {
  await connection();
  await requireHrPage();
  const opts = await listInterviewFilterOptions().catch((err: unknown) => err as Error);
  if (opts instanceof Error) {
    console.error(opts);
    return <SectionError title="Filters could not be loaded" error={opts} className="mx-5 mb-4 sm:mx-6" />;
  }
  return <CalendarFilters jobs={opts.jobs} interviewers={opts.interviewers} />;
}

function titleOf(p: CalendarParams, range: { start: string; end: string }): string {
  if (p.view === "day") return formatDayLabel(p.date, { weekday: "long", day: "numeric", month: "long", year: "numeric" });
  if (p.view === "week") {
    const last = addDays(range.end, -1);
    return `${formatDayLabel(range.start, { day: "numeric", month: "short" })} – ${formatDayLabel(last, { day: "numeric", month: "short", year: "numeric" })}`;
  }
  return formatDayLabel(`${p.date.slice(0, 7)}-01`, { month: "long", year: "numeric" });
}

async function Calendar({ searchParams }: { searchParams: SP }) {
  await connection();
  await requireHrPage();
  const p = parseCalendarParams(await searchParams);
  const range = calendarRange(p.view, p.date);
  const items = await listCalendarInterviews(p).catch((err: unknown) => err as Error);
  const today = todayKey();
  const filters: Record<string, string> = {};
  if (p.status !== "all") filters.status = p.status;
  if (p.interviewer) filters.interviewer = p.interviewer;
  if (p.job) filters.job = p.job;
  if (p.type !== "all") filters.type = p.type;

  return (
    <>
      <CalendarToolbar view={p.view} date={p.date} today={today} title={titleOf(p, range)} />
      {items instanceof Error ? (
        <SectionError title="The calendar could not be loaded" error={items} className="m-5" />
      ) : (
        <>
          <p className="px-5 pb-3 text-xs text-fg-subtle sm:px-6">
            {items.length} interview{items.length === 1 ? "" : "s"} in this {p.view}
            {Object.keys(filters).length > 0 && " (filtered)"}
          </p>
          <InterviewCalendar view={p.view} date={p.date} range={range} items={items} today={today} query={filters} />
        </>
      )}
    </>
  );
}

function Legend() {
  const items = [
    { label: "Scheduled", cls: "border-l-brand bg-brand-soft" },
    { label: "Completed", cls: "border-l-success bg-success-soft" },
    { label: "Cancelled", cls: "border-l-line-strong bg-subtle" },
  ];
  return (
    <ul className="flex flex-wrap gap-4 text-xs text-fg-muted" aria-label="Legend">
      {items.map((i) => (
        <li key={i.label} className="inline-flex items-center gap-2">
          <span className={`inline-block h-3 w-5 rounded-sm border-l-[3px] ${i.cls}`} aria-hidden />
          {i.label}
        </li>
      ))}
    </ul>
  );
}
