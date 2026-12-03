import { Building2, Phone, Video } from "lucide-react";
import Link from "next/link";
import { cn } from "@/lib/cn";
import type { CalendarView, InterviewListItem } from "@/lib/interviews/queries";
import { addDays, dateKeyIn, daysBetween, formatDayLabel, ORG_TIMEZONE, timeIn } from "@/lib/interviews/time";
import { InterviewStatusBadge } from "./interview-badges";

/*
 * Server-rendered calendar. Days and times are in the organisation zone
 * (ORG_TIMEZONE) so the grid is identical on the server and in every browser.
 * Each entry links to the interview's details page.
 */

const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

function groupByDay(items: InterviewListItem[]): Map<string, InterviewListItem[]> {
  const map = new Map<string, InterviewListItem[]>();
  for (const it of items) {
    const key = dateKeyIn(it.starts_at, ORG_TIMEZONE);
    const list = map.get(key) ?? [];
    list.push(it);
    map.set(key, list);
  }
  return map;
}

const TYPE_ICON = { online: Video, onsite: Building2, phone: Phone } as const;

const TONE = {
  scheduled: "border-l-brand bg-brand-soft/70 text-fg hover:bg-brand-soft",
  completed: "border-l-success bg-success-soft/70 text-fg hover:bg-success-soft",
  cancelled: "border-l-line-strong bg-subtle text-fg-subtle line-through decoration-fg-subtle/50 hover:bg-subtle/80",
} as const;

function EventChip({ it, compact = false }: { it: InterviewListItem; compact?: boolean }) {
  const Icon = TYPE_ICON[it.interview_type];
  return (
    <Link
      href={`/hr/interviews/${it.interview_id}`}
      className={cn("block rounded-md border-l-[3px] px-1.5 py-1 text-[0.6875rem] leading-tight transition-colors", TONE[it.status])}
      title={`${timeIn(it.starts_at, ORG_TIMEZONE)}–${timeIn(it.ends_at, ORG_TIMEZONE)} · ${it.candidate_name} · ${it.job_title} · ${it.round_name}`}
    >
      <span className="flex items-center gap-1 font-semibold">
        <span className="tabular-nums">{timeIn(it.starts_at, ORG_TIMEZONE)}</span>
        <Icon className="size-3 shrink-0 opacity-70" aria-hidden />
        <span className="truncate">{it.candidate_name}</span>
      </span>
      {!compact && <span className="block truncate text-fg-muted">{it.round_name}</span>}
    </Link>
  );
}

function EventCard({ it }: { it: InterviewListItem }) {
  const Icon = TYPE_ICON[it.interview_type];
  return (
    <Link
      href={`/hr/interviews/${it.interview_id}`}
      className={cn("flex flex-col gap-1 rounded-xl border border-line border-l-[3px] px-3 py-2.5 text-sm transition-colors", TONE[it.status].replace("line-through", ""))}
    >
      <span className="flex items-center justify-between gap-2">
        <span className="font-semibold tabular-nums">
          {timeIn(it.starts_at, ORG_TIMEZONE)} – {timeIn(it.ends_at, ORG_TIMEZONE)}
        </span>
        <InterviewStatusBadge status={it.status} />
      </span>
      <span className={cn("font-semibold text-fg", it.status === "cancelled" && "line-through decoration-fg-subtle/50")}>{it.candidate_name}</span>
      <span className="text-xs text-fg-muted">{it.job_title}</span>
      <span className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-fg-subtle">
        <span>{it.round_name}</span>
        <span className="inline-flex items-center gap-1">
          <Icon className="size-3" aria-hidden /> {it.interview_type === "onsite" ? "On-site" : it.interview_type === "phone" ? "Phone" : "Online"}
        </span>
        {it.interviewer_names.length > 0 && <span className="truncate">with {it.interviewer_names.join(", ")}</span>}
      </span>
    </Link>
  );
}

function dayHref(base: Record<string, string>, key: string) {
  return `/hr/interviews/calendar?${new URLSearchParams({ ...base, view: "day", date: key }).toString()}`;
}

/** Days with interviews as a stacked list (mobile month/week, and day view). */
function Agenda({ days, byDay, today, emptyText }: { days: string[]; byDay: Map<string, InterviewListItem[]>; today: string; emptyText: string }) {
  const withItems = days.filter((d) => byDay.has(d));
  if (withItems.length === 0) return <p className="px-5 py-10 text-center text-sm text-fg-muted sm:px-6">{emptyText}</p>;
  return (
    <ol className="flex flex-col divide-y divide-line">
      {withItems.map((d) => (
        <li key={d} className="px-5 py-4 sm:px-6">
          <h3 className={cn("mb-2 text-xs font-semibold tracking-wide uppercase", d === today ? "text-brand-ink" : "text-fg-subtle")}>
            {formatDayLabel(d, { weekday: "long", day: "numeric", month: "long" })}
            {d === today && " · Today"}
          </h3>
          <ul className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {byDay.get(d)!.map((it) => (
              <li key={it.interview_id}>
                <EventCard it={it} />
              </li>
            ))}
          </ul>
        </li>
      ))}
    </ol>
  );
}

export function InterviewCalendar({
  view,
  date,
  range,
  items,
  today,
  query,
}: {
  view: CalendarView;
  date: string;
  range: { start: string; end: string };
  items: InterviewListItem[];
  today: string;
  query: Record<string, string>;
}) {
  const byDay = groupByDay(items);
  const days = Array.from({ length: daysBetween(range.start, range.end) }, (_, i) => addDays(range.start, i));

  if (view === "day") {
    return <Agenda days={[date]} byDay={byDay} today={today} emptyText="No interviews on this day." />;
  }

  if (view === "week") {
    return (
      <>
        <div className="hidden grid-cols-7 divide-x divide-line border-t border-line md:grid">
          {days.map((d, i) => {
            const list = byDay.get(d) ?? [];
            return (
              <section key={d} aria-label={formatDayLabel(d)} className="flex min-h-80 min-w-0 flex-col">
                <Link href={dayHref(query, d)} className={cn("flex items-baseline gap-1.5 border-b border-line px-2 py-2 text-xs font-semibold hover:bg-subtle", d === today ? "text-brand-ink" : "text-fg-muted")}>
                  {WEEKDAYS[i]}
                  <span className={cn("text-base tabular-nums", d === today ? "text-brand-ink" : "text-fg")}>{Number(d.slice(8))}</span>
                </Link>
                <ul className="flex flex-1 flex-col gap-1 p-1.5">
                  {list.map((it) => (
                    <li key={it.interview_id}>
                      <EventChip it={it} />
                    </li>
                  ))}
                </ul>
              </section>
            );
          })}
        </div>
        <div className="border-t border-line md:hidden">
          <Agenda days={days} byDay={byDay} today={today} emptyText="No interviews this week." />
        </div>
      </>
    );
  }

  // Month
  const month = date.slice(0, 7);
  return (
    <>
      <div className="hidden border-t border-line md:block">
        <div className="grid grid-cols-7 border-b border-line bg-subtle/60">
          {WEEKDAYS.map((w) => (
            <div key={w} className="px-2 py-2 text-[0.6875rem] font-semibold tracking-wide text-fg-subtle uppercase">
              {w}
            </div>
          ))}
        </div>
        <div className="grid grid-cols-7">
          {days.map((d, i) => {
            const list = byDay.get(d) ?? [];
            const inMonth = d.startsWith(month);
            return (
              <div
                key={d}
                className={cn("flex min-h-28 min-w-0 flex-col gap-1 border-line p-1.5", i % 7 !== 6 && "border-r", i < days.length - 7 && "border-b", !inMonth && "bg-subtle/40")}
              >
                <Link
                  href={dayHref(query, d)}
                  className={cn(
                    "inline-flex size-6 items-center justify-center self-start rounded-full text-xs font-semibold tabular-nums hover:bg-subtle",
                    d === today ? "bg-brand text-brand-fg hover:bg-brand" : inMonth ? "text-fg" : "text-fg-subtle",
                  )}
                  aria-label={`${formatDayLabel(d)}${list.length ? `, ${list.length} interview${list.length === 1 ? "" : "s"}` : ""}`}
                >
                  {Number(d.slice(8))}
                </Link>
                <ul className="flex flex-col gap-1">
                  {list.slice(0, 3).map((it) => (
                    <li key={it.interview_id}>
                      <EventChip it={it} compact />
                    </li>
                  ))}
                </ul>
                {list.length > 3 && (
                  <Link href={dayHref(query, d)} className="px-1 text-[0.6875rem] font-semibold text-brand-ink hover:underline">
                    +{list.length - 3} more
                  </Link>
                )}
              </div>
            );
          })}
        </div>
      </div>
      <div className="border-t border-line md:hidden">
        <Agenda days={days.filter((d) => d.startsWith(month))} byDay={byDay} today={today} emptyText="No interviews this month." />
      </div>
    </>
  );
}
