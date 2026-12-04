import { UserRound } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { RecommendationBadge } from "@/components/ai/ai-badges";
import { Avatar } from "@/components/ui/avatar";
import type { PipelineCard } from "@/lib/applications/queries";
import { cn } from "@/lib/cn";
import { AppliedDate } from "./applied-date";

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

/** One application on the board (compact: everything on four short rows). `footer` holds the stage selector. */
export function ApplicationCard({ card, footer, dragging, draggable }: { card: PipelineCard; footer?: ReactNode; dragging?: boolean; draggable?: boolean }) {
  const assignee = card.assigned_name ?? "Unassigned";
  return (
    <article
      className={cn(
        "group/card relative flex flex-col gap-2 rounded-xl border border-line bg-surface p-2.5 shadow-xs transition-[box-shadow,opacity,border-color]",
        draggable && "cursor-grab active:cursor-grabbing hover:border-line-strong hover:shadow-md",
        dragging && "opacity-40",
      )}
      aria-label={`${card.candidate_name}, ${card.job_title}`}
    >
      <div className="flex items-start gap-2">
        <Avatar name={card.candidate_name} src={card.avatarUrl} size="sm" className="size-7! text-[0.625rem]!" />
        <div className="min-w-0 flex-1">
          <Link
            href={`/hr/applications/${card.application_id}`}
            className="block truncate text-[0.8125rem] leading-5 font-semibold text-fg hover:text-brand-ink hover:underline"
            draggable={false}
            title={card.candidate_name}
          >
            {card.candidate_name}
          </Link>
          <p className="truncate text-xs leading-4 text-fg-muted" title={card.job_title}>
            {card.job_title}
          </p>
        </div>
        <MatchScore score={card.overall_match_score} />
      </div>

      {(card.recommendation || card.top_skills.length > 0) && (
        <div className="flex min-w-0 items-center gap-1.5">
          {card.recommendation && <RecommendationBadge value={card.recommendation} />}
          {card.top_skills.length > 0 && (
            <p className="min-w-0 flex-1 truncate text-[0.6875rem] text-fg-subtle" title={card.top_skills.join(", ")}>
              {card.top_skills.join(" · ")}
            </p>
          )}
        </div>
      )}

      <div className="flex items-center justify-between gap-2 text-[0.6875rem] leading-4 text-fg-subtle">
        <span className="shrink-0">
          Applied <AppliedDate iso={card.applied_at} />
        </span>
        <span className="inline-flex min-w-0 items-center gap-1" title={card.assigned_name ? `Assigned to ${card.assigned_name}` : "Unassigned"}>
          <UserRound className="size-3 shrink-0" aria-hidden />
          <span className="truncate">{assignee}</span>
        </span>
      </div>
      {footer}
    </article>
  );
}
