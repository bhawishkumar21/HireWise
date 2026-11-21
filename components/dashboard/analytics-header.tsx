"use client";

import { useMemo } from "react";
import { DonutChart, type DonutSlice } from "@/components/ui/donut-chart";
import { STATUS_META } from "@/lib/format";
import { APPLICATION_STATUSES, type ScreeningCard } from "@/lib/types";

/** Fixed categorical order for departments — colour follows the department name. */
const DEPT_SLOTS = ["--series-1", "--series-2", "--series-3", "--series-7", "--series-5", "--series-4", "--series-6"];

export function AnalyticsHeader({ cards, allDepartments }: { cards: ScreeningCard[]; allDepartments: string[] }) {
  const status = useMemo<DonutSlice[]>(
    () =>
      APPLICATION_STATUSES.map((s) => ({
        key: s,
        label: STATUS_META[s].label,
        color: STATUS_META[s].color,
        value: cards.filter((c) => c.status === s).length,
      })),
    [cards],
  );

  const departments = useMemo<DonutSlice[]>(() => {
    const counts = new Map<string, number>();
    for (const c of cards) counts.set(c.department, (counts.get(c.department) ?? 0) + 1);

    const slices: DonutSlice[] = [];
    let other = 0;
    allDepartments.forEach((name, i) => {
      const value = counts.get(name) ?? 0;
      if (i < DEPT_SLOTS.length) slices.push({ key: name, label: name, value, color: `var(${DEPT_SLOTS[i]})` });
      else other += value;
    });
    if (other > 0) slices.push({ key: "__other", label: "Other", value: other, color: "var(--series-other)" });
    return slices;
  }, [cards, allDepartments]);

  const outcome = useMemo<DonutSlice[]>(() => {
    const scored = cards.filter((c) => c.ai_overall_score !== null);
    const pass = scored.filter((c) => (c.ai_overall_score ?? 0) >= c.min_passing_score).length;
    return [
      { key: "pass", label: "Meets threshold", value: pass, color: "var(--series-3)" },
      { key: "fail", label: "Below threshold", value: scored.length - pass, color: "var(--series-2)" },
      { key: "pending", label: "Awaiting AI", value: cards.length - scored.length, color: "var(--series-4)" },
    ];
  }, [cards]);

  const avgScore = useMemo(() => {
    const scored = cards.map((c) => c.ai_overall_score).filter((s): s is number => s !== null);
    return scored.length ? Math.round(scored.reduce((a, b) => a + b, 0) / scored.length) : null;
  }, [cards]);

  return (
    <section aria-label="Pipeline analytics" className="grid gap-4 md:grid-cols-3">
      <DonutChart title="Pipeline status" subtitle="Applications by current stage" data={status} unit="applicants" />
      <DonutChart title="Department share" subtitle="Where applicants are applying" data={departments} unit="applicants" />
      <DonutChart
        title="Screening outcome"
        subtitle={avgScore === null ? "AI score vs. job threshold" : `Average AI score ${avgScore}%`}
        data={outcome}
        unit="screened"
      />
    </section>
  );
}
