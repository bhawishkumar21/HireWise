import { Card, CardHeader } from "@/components/ui/card";
import { cn } from "@/lib/cn";
import type { CriterionKey, CriterionResult } from "@/lib/ai/scoring";

const ORDER: CriterionKey[] = ["technical", "experience", "education", "projects"];
const COLOR: Record<CriterionKey, string> = {
  technical: "var(--series-1)",
  experience: "var(--series-3)",
  education: "var(--series-7)",
  projects: "var(--series-4)",
};

/** Per-criterion score, weight, contribution and the rule that produced it. */
export function ScoreBreakdown({ criteria }: { criteria: Record<CriterionKey, CriterionResult> }) {
  return (
    <Card as="section" aria-labelledby="breakdown-title">
      <CardHeader title={<span id="breakdown-title">Score breakdown</span>} description="Weights come from the job's screening configuration at the time of screening." />
      <ul className="flex flex-col divide-y divide-line px-5 pt-1 pb-2 sm:px-6">
        {ORDER.map((k) => {
          const c = criteria[k];
          const muted = c.status !== "assessed";
          return (
            <li key={k} className="py-4">
              <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                <span className="inline-flex items-center gap-2 text-sm font-semibold text-fg">
                  <span className="size-2.5 rounded-[3px]" style={{ background: COLOR[k] }} aria-hidden />
                  {c.label}
                </span>
                <span className="text-xs text-fg-subtle">weight {c.weight}%</span>
                <span className="ml-auto text-sm font-bold text-fg tabular-nums">
                  {c.score === null ? (
                    <span className={cn("rounded-md px-1.5 py-0.5 text-xs font-semibold", c.status === "not_applicable" ? "bg-subtle text-fg-subtle" : "bg-warning-soft text-warning-ink")}>
                      {c.status === "not_applicable" ? "Not applicable" : "Unavailable"}
                    </span>
                  ) : (
                    `${c.score}`
                  )}
                </span>
                {c.contribution !== null && <span className="w-24 text-right text-xs text-fg-subtle tabular-nums">+{c.contribution} pts</span>}
              </div>
              <div className="mt-2 h-2 overflow-hidden rounded-full bg-subtle" role="meter" aria-label={`${c.label} score`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={c.score ?? 0}>
                {!muted && <div className="h-full rounded-full" style={{ width: `${c.score}%`, background: COLOR[k] }} />}
              </div>
              <p className="mt-1.5 text-xs text-fg-muted">{c.explanation}</p>
            </li>
          );
        })}
      </ul>
    </Card>
  );
}
