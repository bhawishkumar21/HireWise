import { CircleAlert, CircleCheck, CircleDashed, Clock, Loader2, Sparkles, ThumbsDown, ThumbsUp, Minus } from "lucide-react";
import { Badge, type BadgeTone } from "@/components/ui/badge";
import type { ParsingStatus, ScreeningStatus } from "@/lib/ai/queries";
import type { Recommendation } from "@/lib/ai/scoring";

const PARSING: Record<ParsingStatus | "not_parsed", { label: string; tone: BadgeTone; icon: typeof Clock }> = {
  not_parsed: { label: "Not parsed", tone: "neutral", icon: CircleDashed },
  pending: { label: "Pending", tone: "neutral", icon: Clock },
  processing: { label: "Processing", tone: "info", icon: Loader2 },
  review_required: { label: "Review required", tone: "warning", icon: CircleAlert },
  completed: { label: "Completed", tone: "success", icon: CircleCheck },
  failed: { label: "Failed", tone: "danger", icon: CircleAlert },
};

export function ParsingStatusBadge({ status }: { status: ParsingStatus | null }) {
  const m = PARSING[status ?? "not_parsed"];
  const Icon = m.icon;
  return (
    <Badge tone={m.tone} icon={<Icon className={`size-3 ${status === "processing" ? "animate-spin" : ""}`} aria-hidden />}>
      {m.label}
    </Badge>
  );
}

const SCREENING: Record<ScreeningStatus, { label: string; tone: BadgeTone }> = {
  pending: { label: "Pending", tone: "neutral" },
  processing: { label: "Processing", tone: "info" },
  completed: { label: "Completed", tone: "success" },
  failed: { label: "Failed", tone: "danger" },
};

export function ScreeningStatusBadge({ status }: { status: ScreeningStatus }) {
  return <Badge tone={SCREENING[status].tone}>{SCREENING[status].label}</Badge>;
}

export const RECOMMENDATION_META: Record<Recommendation, { label: string; tone: BadgeTone; icon: typeof ThumbsUp }> = {
  strong_match: { label: "Strong match", tone: "success", icon: ThumbsUp },
  potential_match: { label: "Potential match", tone: "info", icon: Minus },
  low_match: { label: "Low match", tone: "neutral", icon: ThumbsDown },
};

export function RecommendationBadge({ value, size = "sm" }: { value: Recommendation | null; size?: "sm" | "md" }) {
  if (!value) return <span className="text-xs text-fg-subtle">—</span>;
  const m = RECOMMENDATION_META[value];
  const Icon = m.icon;
  return (
    <Badge tone={m.tone} size={size} icon={<Icon className="size-3" aria-hidden />}>
      {m.label}
    </Badge>
  );
}

export function AiAdvisoryNote({ className = "" }: { className?: string }) {
  return (
    <p className={`flex items-start gap-2 text-xs text-fg-subtle ${className}`}>
      <Sparkles className="mt-0.5 size-3.5 shrink-0 text-ai-ink" aria-hidden />
      AI assessments are decision support only and can be wrong. They never shortlist or reject anyone — HR reviews the evidence and makes every decision.
    </p>
  );
}
