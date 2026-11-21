"use client";

import { formatDateTime } from "@/lib/format";
import { useHydrated } from "@/lib/use-hydrated";

/** Shows a timestamp in UTC on the server, then in the viewer's own time zone. */
export function LocalTime({ iso, className }: { iso: string; className?: string }) {
  const hydrated = useHydrated();
  return (
    <time dateTime={iso} className={className}>
      {formatDateTime(iso, hydrated ? undefined : "UTC")}
    </time>
  );
}
