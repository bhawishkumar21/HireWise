import { isDateKey } from "@/lib/interviews/time";
import { param, type SearchParamsRecord } from "@/lib/list-params";

/** Reporting window. Presets count back from now; "custom" uses whole days (UTC). */
export const PERIODS = [
  { value: "7d", label: "Last 7 days", days: 7 },
  { value: "30d", label: "Last 30 days", days: 30 },
  { value: "90d", label: "Last 90 days", days: 90 },
  { value: "all-time", label: "All time", days: null },
] as const;
export type PeriodKey = (typeof PERIODS)[number]["value"] | "custom";

export interface Period {
  key: PeriodKey;
  from: Date | null; // inclusive
  to: Date | null; // exclusive
  label: string;
}

export function resolvePeriod(sp: SearchParamsRecord, fallback: PeriodKey = "30d"): Period {
  const fromKey = param(sp, "from");
  const toKey = param(sp, "to");
  if (isDateKey(fromKey) || isDateKey(toKey)) {
    const from = isDateKey(fromKey) ? new Date(`${fromKey}T00:00:00Z`) : null;
    const to = isDateKey(toKey) ? new Date(new Date(`${toKey}T00:00:00Z`).getTime() + 864e5) : null;
    const label = `${isDateKey(fromKey) ? fromKey : "Beginning"} to ${isDateKey(toKey) ? toKey : "today"}`;
    return { key: "custom", from, to, label };
  }
  const preset = PERIODS.find((p) => p.value === param(sp, "period")) ?? PERIODS.find((p) => p.value === fallback)!;
  return { key: preset.value, from: preset.days ? new Date(Date.now() - preset.days * 864e5) : null, to: null, label: preset.label };
}

export function inPeriod(iso: string | null | undefined, p: Period): boolean {
  if (!iso) return false;
  const t = new Date(iso).getTime();
  return (!p.from || t >= p.from.getTime()) && (!p.to || t < p.to.getTime());
}
