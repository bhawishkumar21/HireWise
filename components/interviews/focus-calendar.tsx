"use client";

import gsap from "gsap";
import { Building2, CalendarPlus, Phone, Video } from "lucide-react";
import Link from "next/link";
import { useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent, type MouseEvent, type ReactNode } from "react";
import { cn } from "@/lib/cn";
import type { InterviewStatus, StoredInterviewType } from "@/lib/interviews/constants";
import { addDays, dateKeyIn, formatDayLabel, ORG_TIMEZONE, timeIn } from "@/lib/interviews/time";

/*
 * Month calendar with a focused day.
 *
 *  - Opens on today (or the date in the URL, when it is in this month); that
 *    day's number is drawn larger in the grid and flies into the focus panel,
 *    which lists every interview on the day.
 *  - Choosing another date moves the focus there: the number travels from the
 *    grid cell into the panel (a FLIP done with GSAP, transform only) and the
 *    day's interviews cross-fade in. The URL's ?date= is kept in step with
 *    history.replaceState, so a reload returns to the same day.
 *  - Data: the server passes the interviews already fetched for the visible
 *    range (interviews_overview, filtered by the page's filters). Nothing is
 *    invented; days and times use the organisation time zone like the rest of
 *    the calendar, so server and browser agree.
 *  - Keyboard: one tab stop; arrow keys move by day/week, Home/End jump to
 *    the start/end of the week.
 *  - Reduced motion (accessible-animation, tiered): no travel, a short fade.
 */

export interface FocusEvent {
  id: string;
  startsAt: string;
  endsAt: string;
  timezone: string;
  status: InterviewStatus;
  type: StoredInterviewType;
  candidate: string;
  job: string;
  round: string;
  interviewers: string[];
}

const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const TYPE_ICON = { online: Video, onsite: Building2, phone: Phone } as const;
const TYPE_LABEL = { online: "Online", onsite: "On-site", phone: "Phone" } as const;
const DOT = { scheduled: "bg-[linear-gradient(140deg,var(--brand),var(--pink))]", completed: "bg-success", cancelled: "bg-line-strong" } as const;
/** Status dots on the neon focus panel (white text, both themes). */
const PANEL_DOT = { scheduled: "bg-white", completed: "bg-[#6ee7a8]", cancelled: "bg-white/40" } as const;
const STATUS_LABEL = { scheduled: "Scheduled", completed: "Completed", cancelled: "Cancelled" } as const;

export function FocusCalendar({
  days,
  month,
  today,
  initial,
  events,
  demo = false,
}: {
  /** Every date key in the visible grid (whole weeks, Monday first). */
  days: string[];
  /** "YYYY-MM" of the month being shown. */
  month: string;
  today: string;
  /** The day to focus first. */
  initial: string;
  events: FocusEvent[];
  /** Marketing preview: rows are not links and the URL is left alone. */
  demo?: boolean;
}) {
  const [selected, setSelected] = useState(initial);
  const byDay = useMemo(() => {
    const map = new Map<string, FocusEvent[]>();
    for (const e of events) {
      const k = dateKeyIn(e.startsAt, ORG_TIMEZONE);
      map.set(k, [...(map.get(k) ?? []), e]);
    }
    return map;
  }, [events]);

  const gridRef = useRef<HTMLDivElement>(null);
  const panelNumRef = useRef<HTMLSpanElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const fromRect = useRef<DOMRect | null>(null);
  const firstRun = useRef(true);

  // Animate the focus change after React has committed the new day.
  useLayoutEffect(() => {
    const num = panelNumRef.current;
    const list = listRef.current;
    if (!num || !list) return;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    // On first open, the travel starts from the focused cell in the grid.
    if (firstRun.current) {
      firstRun.current = false;
      fromRect.current = gridRef.current?.querySelector<HTMLElement>(`[data-day="${selected}"] [data-num]`)?.getBoundingClientRect() ?? null;
    }
    const from = fromRect.current;
    fromRect.current = null;
    const ctx = gsap.context(() => {
      const rows = list.querySelectorAll("[data-row]");
      if (reduce) {
        gsap.fromTo(list, { autoAlpha: 0 }, { autoAlpha: 1, duration: 0.15 });
        return;
      }
      if (from) {
        const to = num.getBoundingClientRect();
        const scale = from.height / to.height;
        gsap.fromTo(
          num,
          { x: from.left - to.left, y: from.top - to.top, scale, transformOrigin: "0 0" },
          { x: 0, y: 0, scale: 1, duration: 0.7, ease: "expo.out", clearProps: "transform" },
        );
      }
      gsap.fromTo(rows, { y: 14, autoAlpha: 0 }, { y: 0, autoAlpha: 1, duration: 0.45, ease: "power3.out", stagger: 0.05, delay: from ? 0.12 : 0 });
    });
    return () => ctx.revert();
  }, [selected]);

  function choose(key: string, origin?: HTMLElement | null) {
    if (key === selected) return;
    fromRect.current = origin?.querySelector<HTMLElement>("[data-num]")?.getBoundingClientRect() ?? null;
    setSelected(key);
    if (demo) return;
    const url = new URL(window.location.href);
    url.searchParams.set("date", key);
    window.history.replaceState(null, "", url);
  }

  function onCellClick(e: MouseEvent<HTMLButtonElement>, key: string) {
    choose(key, e.currentTarget);
  }

  function onKeyDown(e: KeyboardEvent<HTMLDivElement>) {
    const i = days.indexOf(selected);
    if (i < 0) return;
    const col = i % 7;
    const delta: Record<string, number> = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7, Home: -col, End: 6 - col };
    const d = delta[e.key];
    if (d === undefined) return;
    e.preventDefault();
    const next = days[i + d];
    if (!next) return;
    const grid = e.currentTarget;
    const cell = grid.querySelector<HTMLButtonElement>(`[data-day="${next}"]`);
    choose(next, cell);
    requestAnimationFrame(() => grid.querySelector<HTMLButtonElement>(`[data-day="${next}"]`)?.focus());
  }

  const list = byDay.get(selected) ?? [];
  const isToday = selected === today;
  const sel = new Date(`${selected}T12:00:00Z`);

  return (
    <div className="grid lg:grid-cols-[minmax(19rem,22rem)_minmax(0,1fr)]">
      {/* ---------- Focus panel ---------- */}
      <section aria-live="polite" aria-label="Selected day" className="order-2 neon-panel relative flex min-w-0 flex-col overflow-hidden lg:order-1 lg:min-h-[36rem]">
        {/* thin HUD rings behind the numeral (decorative) */}
        <svg viewBox="0 0 200 200" className="pointer-events-none absolute -top-16 -right-16 size-64 text-white/15" fill="none" stroke="currentColor" aria-hidden>
          <circle cx="100" cy="100" r="96" strokeWidth="1" />
          <circle cx="100" cy="100" r="74" strokeWidth="1" strokeDasharray="2 6" />
          <circle cx="100" cy="100" r="52" strokeWidth="1" />
        </svg>
        <header className="relative px-6 pt-6 pb-5 sm:px-7">
          <p className="text-sm font-semibold text-white/70">
            {isToday ? "Today" : formatDayLabel(selected, { weekday: "long" })}
            <span className="text-white/45"> · {formatDayLabel(selected, { month: "long", year: "numeric" })}</span>
          </p>
          <div className="mt-1 flex items-end gap-4">
            <span ref={panelNumRef} className="inline-block font-display text-[6.5rem] leading-[0.8] font-bold tracking-[-0.06em] tabular-nums will-change-transform">
              {sel.getUTCDate()}
            </span>
            <span className="mb-2 text-sm leading-snug text-white/70">
              <span className="block font-display text-2xl font-bold tracking-[-0.03em] text-white">{list.length}</span>
              interview{list.length === 1 ? "" : "s"}
            </span>
          </div>
        </header>
        <div ref={listRef} className="relative flex flex-1 flex-col gap-2 px-4 pb-5 sm:px-5">
          {list.length === 0 ? (
            <div data-row className="flex flex-1 flex-col items-start justify-center gap-4 rounded-2xl border border-dashed border-white/25 px-5 py-8">
              <svg viewBox="0 0 48 48" className="size-10 text-white/45" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden>
                <rect x="7" y="10" width="34" height="30" rx="5" />
                <path d="M7 19h34M16 6v8M32 6v8M19 29h10" strokeLinecap="round" />
              </svg>
              <div>
                <p className="font-semibold text-white">{isToday ? "Nothing booked today" : "No interviews on this day"}</p>
                <p className="mt-1 text-sm text-white/65">Pick another date, or book a round for a shortlisted candidate.</p>
              </div>
              <RowLink
                href={demo ? null : "/hr/interviews/new"}
                className="inline-flex h-9 items-center gap-2 rounded-full bg-white px-4 text-sm font-semibold text-[#3a138f] shadow-[0_8px_24px_-10px_rgba(0,0,0,0.5)] transition-transform duration-150 active:scale-[0.97]"
              >
                <CalendarPlus className="size-4" aria-hidden /> Schedule interview
              </RowLink>
            </div>
          ) : (
            <ol className="flex flex-col gap-2">
              {list.map((e) => {
                const Icon = TYPE_ICON[e.type];
                return (
                  <li key={e.id} data-row>
                    <RowLink
                      href={demo ? null : `/hr/interviews/${e.id}`}
                      className="group grid grid-cols-[4.25rem_minmax(0,1fr)] gap-3 rounded-2xl bg-white/[0.1] p-3.5 ring-1 ring-white/10 backdrop-blur-sm transition-colors hover:bg-white/[0.17]"
                    >
                      <span className="flex flex-col text-sm leading-tight font-semibold tabular-nums">
                        {timeIn(e.startsAt, ORG_TIMEZONE)}
                        <span className="text-xs font-medium text-white/55">{timeIn(e.endsAt, ORG_TIMEZONE)}</span>
                      </span>
                      <span className="min-w-0">
                        <span className={cn("block truncate font-semibold", e.status === "cancelled" && "line-through decoration-white/50")}>{e.candidate}</span>
                        <span className="block truncate text-xs text-white/70">
                          {e.round} · {e.job}
                        </span>
                        <span className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[0.6875rem] font-semibold text-white/65">
                          <span className="inline-flex items-center gap-1.5">
                            <span className={cn("size-1.5 rounded-full", PANEL_DOT[e.status])} aria-hidden />
                            {STATUS_LABEL[e.status]}
                          </span>
                          <span className="inline-flex items-center gap-1">
                            <Icon className="size-3" aria-hidden /> {TYPE_LABEL[e.type]}
                          </span>
                          {e.interviewers.length > 0 && <span className="truncate">with {e.interviewers.join(", ")}</span>}
                        </span>
                      </span>
                    </RowLink>
                  </li>
                );
              })}
            </ol>
          )}
        </div>
      </section>

      {/* ---------- Month grid ---------- */}
      <div className="order-1 min-w-0 border-line lg:order-2 lg:border-l">
        <div className="grid grid-cols-7 border-b border-line">
          {WEEKDAYS.map((w) => (
            <div key={w} className="px-1 py-2.5 text-center text-xs font-semibold text-fg-subtle sm:px-3 sm:text-left">
              {w}
            </div>
          ))}
        </div>
        <div ref={gridRef} role="group" aria-label={formatDayLabel(`${month}-01`, { month: "long", year: "numeric" })} onKeyDown={onKeyDown} className="grid grid-cols-7">
          {days.map((d, i) => {
            const n = byDay.get(d) ?? [];
            const inMonth = d.startsWith(month);
            const on = d === selected;
            const tday = d === today;
            return (
              <button
                key={d}
                type="button"
                data-day={d}
                tabIndex={on ? 0 : -1}
                aria-pressed={on}
                aria-label={`${formatDayLabel(d)}${tday ? ", today" : ""}${n.length ? `, ${n.length} interview${n.length === 1 ? "" : "s"}` : ", no interviews"}`}
                onClick={(e) => onCellClick(e, d)}
                className={cn(
                  "group relative flex aspect-square min-w-0 cursor-pointer flex-col items-center justify-between border-line p-1 text-left transition-colors duration-200 sm:aspect-auto sm:min-h-24 sm:items-stretch sm:p-2.5",
                  i % 7 !== 6 && "border-r",
                  i < days.length - 7 && "border-b",
                  !inMonth && "bg-subtle/50",
                  on ? "bg-[linear-gradient(160deg,var(--brand-soft),color-mix(in_srgb,var(--ai-soft)_60%,transparent))]" : "hover:bg-subtle",
                  "focus-visible:z-10 focus-visible:outline-offset-[-2px]",
                )}
              >
                <span
                  data-num
                  className={cn(
                    "inline-flex items-center justify-center self-center rounded-full font-display leading-none font-bold tabular-nums transition-[transform,background-color,color] duration-300 sm:self-start",
                    tday ? "size-9 text-lg sm:size-11 sm:text-2xl" : "size-7 text-sm sm:size-8 sm:text-base",
                    tday
                      ? "bg-[linear-gradient(140deg,var(--brand),var(--ai))] text-white shadow-[var(--glow-brand)]"
                      : on
                        ? "bg-fg text-canvas"
                        : inMonth
                          ? "text-fg"
                          : "text-fg-subtle",
                    on && "sm:scale-110",
                  )}
                >
                  {Number(d.slice(8))}
                </span>
                {n.length > 0 && (
                  <span className="flex items-center gap-1 sm:mt-auto sm:gap-1.5" aria-hidden>
                    <span className="flex gap-0.5">
                      {n.slice(0, 3).map((e) => (
                        <span key={e.id} className={cn("size-1.5 rounded-full", DOT[e.status])} />
                      ))}
                    </span>
                    <span className="hidden truncate text-[0.6875rem] font-semibold text-fg-muted sm:inline">
                      {n.length} interview{n.length === 1 ? "" : "s"}
                    </span>
                  </span>
                )}
                {tday && <span className="absolute top-2.5 right-2.5 hidden text-[0.6875rem] font-semibold text-brand-ink xl:inline">Today</span>}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}

function RowLink({ href, className, children }: { href: string | null; className: string; children: ReactNode }) {
  return href ? (
    <Link href={href} className={className}>
      {children}
    </Link>
  ) : (
    <div className={className}>{children}</div>
  );
}

/** Whole Monday-first weeks covering a month. */
export function monthGrid(rangeStart: string, rangeEnd: string): string[] {
  const out: string[] = [];
  for (let d = rangeStart; d < rangeEnd; d = addDays(d, 1)) out.push(d);
  return out;
}
