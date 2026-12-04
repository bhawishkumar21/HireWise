"use client";

import { formatDateTime } from "@/lib/format";
import { useHydrated } from "@/lib/use-hydrated";

/** Short "29 Nov" date for compact cards; the full local timestamp is in the tooltip. */
export function AppliedDate({ iso }: { iso: string }) {
  const hydrated = useHydrated();
  const tz = hydrated ? undefined : "UTC";
  const short = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", timeZone: tz }).format(new Date(iso));
  return (
    <time dateTime={iso} title={`Applied ${formatDateTime(iso, tz)}`}>
      {short}
    </time>
  );
}
