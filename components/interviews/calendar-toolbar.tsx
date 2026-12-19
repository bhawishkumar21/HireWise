"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";
import { useUrlParams } from "@/components/filters/use-url-params";
import { Button } from "@/components/ui/button";
import { SegmentedControl } from "@/components/ui/sliding-tabs";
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
        <SegmentedControl options={VIEWS} value={view} onChange={(v) => set({ view: v === "month" ? null : v })} label="Calendar view" />
      </div>
    </div>
  );
}
