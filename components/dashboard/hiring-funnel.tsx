import { Filter } from "lucide-react";
import { Card, CardHeader } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import type { DashboardSummary } from "@/lib/types";

const STAGES = [
  { key: "applied", label: "Applied", hint: "All applications", color: "var(--series-1)" },
  { key: "reviewed", label: "Reviewed", hint: "Past screening", color: "var(--series-4)" },
  { key: "shortlisted", label: "Shortlisted", hint: "Shortlisted or further", color: "var(--series-3)" },
  { key: "interviewed", label: "Interviewed", hint: "Interview completed", color: "var(--series-7)" },
  { key: "selected", label: "Selected", hint: "Final selection", color: "var(--series-6)" },
] as const;

/** Stage counts as proportional bars, with conversion from the previous stage. */
export function HiringFunnel({ funnel }: { funnel: DashboardSummary["funnel"] }) {
  const top = funnel.applied;

  return (
    <Card as="section" aria-labelledby="funnel-title" className="flex flex-col">
      <CardHeader title={<span id="funnel-title">Hiring funnel</span>} description="How applications progress through the pipeline" />
      {top === 0 ? (
        <EmptyState icon={<Filter />} title="No pipeline data yet" description="Stages appear once applications arrive." className="py-10" />
      ) : (
        <ol className="flex flex-1 flex-col justify-center gap-4 px-5 pt-5 pb-6 sm:px-6">
          {STAGES.map((stage, i) => {
            const value = funnel[stage.key];
            const prev = i === 0 ? null : funnel[STAGES[i - 1].key];
            const pct = top > 0 ? (value / top) * 100 : 0;
            const conversion = prev ? Math.round((value / prev) * 100) : null;
            return (
              <li key={stage.key}>
                <div className="mb-1.5 flex items-baseline gap-2 text-sm">
                  <span className="font-semibold text-fg">{stage.label}</span>
                  <span className="hidden text-xs text-fg-subtle sm:inline">{stage.hint}</span>
                  <span className="ml-auto font-bold text-fg tabular-nums">{value}</span>
                  {conversion !== null && (
                    <span className="w-12 text-right text-xs text-fg-subtle tabular-nums" title={`${conversion}% of the previous stage`}>
                      {conversion}%
                    </span>
                  )}
                  {conversion === null && <span className="w-12" aria-hidden />}
                </div>
                <div
                  className="h-2.5 overflow-hidden rounded-full bg-subtle"
                  role="meter"
                  aria-label={`${stage.label}: ${value} of ${top}`}
                  aria-valuemin={0}
                  aria-valuemax={top}
                  aria-valuenow={value}
                >
                  <div
                    className="h-full rounded-full transition-[width] duration-700"
                    style={{ width: `${Math.max(pct, value > 0 ? 2 : 0)}%`, background: stage.color }}
                  />
                </div>
              </li>
            );
          })}
          <li className="text-xs text-fg-subtle">Percentages show conversion from the previous stage.</li>
        </ol>
      )}
    </Card>
  );
}
