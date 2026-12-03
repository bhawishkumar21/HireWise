import { cn } from "@/lib/cn";
import { formatDateIn, formatTimeRange } from "@/lib/interviews/time";

/**
 * Interview date and time in an explicit zone (the interview's own zone by
 * default), so the server render and the browser always agree.
 */
export function InterviewWhen({
  startsAt,
  endsAt,
  timezone,
  layout = "inline",
  className,
}: {
  startsAt: string;
  endsAt: string;
  timezone: string;
  layout?: "inline" | "stacked";
  className?: string;
}) {
  const date = formatDateIn(startsAt, timezone);
  const time = formatTimeRange(startsAt, endsAt, timezone);
  if (layout === "stacked") {
    return (
      <span className={cn("flex flex-col", className)}>
        <time dateTime={startsAt} className="font-medium whitespace-nowrap text-fg">
          {date}
        </time>
        <span className="text-xs whitespace-nowrap text-fg-subtle tabular-nums">{time}</span>
      </span>
    );
  }
  return (
    <time dateTime={startsAt} className={cn("tabular-nums", className)}>
      {date} · {time}
    </time>
  );
}
