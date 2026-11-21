"use client";

import { DonutChart } from "@/components/ui/donut-chart";
import { STATUS_META } from "@/lib/format";
import { APPLICATION_STATUS_ORDER } from "@/lib/labels";
import type { DashboardSummary } from "@/lib/types";

export function StatusDistribution({ counts }: { counts: DashboardSummary["status_counts"] }) {
  return (
    <DonutChart
      title="Application status distribution"
      subtitle="Every application by its current stage"
      unit="applications"
      stacked
      emptyText="No applications yet — this fills in as candidates apply."
      data={APPLICATION_STATUS_ORDER.map((s) => ({
        key: s,
        label: STATUS_META[s].label,
        value: counts[s] ?? 0,
        color: STATUS_META[s].color,
      }))}
    />
  );
}
