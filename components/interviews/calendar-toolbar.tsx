"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";
import { useUrlParams } from "@/components/filters/use-url-params";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/cn";
import type { CalendarView } from "@/lib/interviews/queries";
import { addDays, addMonths, isDateKey } from "@/lib/interviews/time";

const VIEWS: { value: CalendarView; label: string }[] = [
  { value: "month", label: "Month" },
  { value: "week", label: "Week" },
  { value: "day", label: "Day" },
];

/** Period navigation and view switcher; state lives in the URL (view, date). */
export function CalendarToolbar({ view, date, today, title }: { view: CalendarView; date: string; today: string; title: string }) {
  const { set, pending } = useUrlParams();
  const step = (dir: 1 | -1) => (view === "month" ? addMonths(date, dir) : addDays(date, view === "week" ? 7 * dir : dir));

  return (
    <div className={cn("flex flex-col gap-3 px-5 py-4 sm:flex-row sm:items-center sm:px-6", pending && "opacity-60")} aria-busy={pending}>
      <div className="flex items-center gap-2">
        <Button variant="secondary" size="icon" onClick={() => set({ date: step(-1) })} aria-label={`Previous ${view}`}>
          <ChevronLeft className="size-4" aria-hidden />
        </Button>
        <Button variant="secondary" size="icon" onClick={() => set({ date: step(1) })} aria-label={`Next ${view}`}>
          <ChevronRight className="size-4" aria-hidden />
        </Button>
        <Button variant="ghost" size="sm" onClick={() => set({ date: date === today ? null : today })} disabled={date === today}>
          Today
        </Button>
        <h2 className="ml-1 text-base font-bold tracking-tight text-fg sm:text-lg" aria-live="polite">
          {title}
        </h2>
      </div>
      <div className="flex flex-wrap items-center gap-2 sm:ml-auto">
        <input
          type="date"
          value={date}
          onChange={(e) => isDateKey(e.target.value) && set({ date: e.target.value })}
          aria-label="Go to date"
          className="control h-9 w-auto px-2.5 text-[0.8125rem]"
        />
        <div role="group" aria-label="Calendar view" className="inline-flex rounded-lg border border-line-strong bg-surface p-0.5">
          {VIEWS.map((v) => (
            <button
              key={v.value}
              type="button"
              aria-pressed={view === v.value}
              onClick={() => set({ view: v.value === "month" ? null : v.value })}
              className={cn(
                "h-8 rounded-md px-3 text-[0.8125rem] font-semibold transition-colors",
                view === v.value ? "bg-brand-soft text-brand-ink" : "text-fg-muted hover:text-fg",
              )}
            >
              {v.label}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
