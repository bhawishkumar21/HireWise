import { ScoreRing } from "@/components/ui/score-ring";
import { cn } from "@/lib/cn";

/** Large overall score with an evidence-coverage caption. */
export function MatchScoreIndicator({ score, coverage, className }: { score: number; coverage: number | null; className?: string }) {
  return (
    <div className={cn("flex flex-col items-center gap-2", className)}>
      <ScoreRing value={score} size={132} stroke={11} label="match" tone="ai" />
      {coverage !== null && (
        <p className="text-center text-xs text-fg-subtle">
          Based on <span className="font-semibold text-fg tabular-nums">{coverage}%</span> of the weighted criteria
        </p>
      )}
    </div>
  );
}
