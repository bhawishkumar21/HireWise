import { GripVertical, UserRound } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { RecommendationBadge } from "@/components/ai/ai-badges";
import { Avatar } from "@/components/ui/avatar";
import { LocalTime } from "@/components/ui/local-time";
import type { PipelineCard } from "@/lib/applications/queries";
import { cn } from "@/lib/cn";

/** Score chip: neutral when there's no AI result — the pipeline works without AI. */
export function MatchScore({ score }: { score: number | null }) {
  if (score === null) return <span className="text-[0.6875rem] font-medium text-fg-subtle">No AI score</span>;
  const tone = score >= 75 ? "text-success-ink bg-success-soft" : score >= 50 ? "text-warning-ink bg-warning-soft" : "text-fg-muted bg-subtle";
  return (
    <span className={cn("inline-flex items-baseline gap-0.5 rounded-md px-1.5 py-0.5 text-xs font-bold tabular-nums", tone)} title="AI match score (advisory)">
      {Math.round(score)}
      <span className="text-[0.625rem] font-semibold opacity-75">/100</span>
    </span>
  );
}

/** One application on the board. `footer` holds the stage selector. */
export function ApplicationCard({ card, footer, dragging, draggable }: { card: PipelineCard; footer?: ReactNode; dragging?: boolean; draggable?: boolean }) {
  return (
    <article
      className={cn(
        "group/card relative flex flex-col gap-2.5 rounded-xl border border-line bg-surface p-3 shadow-sm transition-[box-shadow,opacity,border-color]",
        draggable && "cursor-grab active:cursor-grabbing hover:border-line-strong hover:shadow-md",
        dragging && "opacity-40",
      )}
      aria-label={`${card.candidate_name}, ${card.job_title}`}
    >
      <div className="flex items-start gap-2.5">
        <Avatar name={card.candidate_name} src={card.avatarUrl} size="sm" />
        <div className="min-w-0 flex-1">
          <Link
            href={`/hr/applications/${card.application_id}`}
            className="block truncate text-sm font-semibold text-fg hover:text-brand-ink hover:underline"
            draggable={false}
          >
            {card.candidate_name}
          </Link>
          <p className="truncate text-xs text-fg-muted" title={card.job_title}>
            {card.job_title}
          </p>
        </div>
        {draggable && <GripVertical className="mt-0.5 hidden size-4 shrink-0 text-fg-subtle opacity-0 transition-opacity group-hover/card:opacity-100 md:block" aria-hidden />}
      </div>

      <div className="flex flex-wrap items-center gap-1.5">
        <MatchScore score={card.overall_match_score} />
        {card.recommendation && <RecommendationBadge value={card.recommendation} />}
      </div>

      {card.top_skills.length > 0 && (
        <p className="truncate text-[0.6875rem] text-fg-subtle" title={card.top_skills.join(", ")}>
          {card.top_skills.join(" · ")}
        </p>
      )}

      <div className="flex items-center justify-between gap-2 text-[0.6875rem] text-fg-subtle">
        <span>
          Applied <LocalTime iso={card.applied_at} />
        </span>
        <span className="inline-flex min-w-0 items-center gap-1" title={card.assigned_name ? `Assigned to ${card.assigned_name}` : "Unassigned"}>
          <UserRound className="size-3 shrink-0" aria-hidden />
          <span className="truncate">{card.assigned_name ?? "Unassigned"}</span>
        </span>
      </div>
      {footer}
    </article>
  );
}
