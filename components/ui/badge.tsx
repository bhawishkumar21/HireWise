import { Check, Sparkles, X } from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "@/lib/cn";
import { STATUS_META } from "@/lib/format";
import type { ApplicationStatus } from "@/lib/types";

export type BadgeTone = "neutral" | "brand" | "success" | "warning" | "danger" | "info" | "ai";

const TONES: Record<BadgeTone, string> = {
  neutral: "border-line bg-subtle text-fg-muted",
  brand: "border-brand/20 bg-brand-soft text-brand-ink",
  success: "border-success/25 bg-success-soft text-success-ink",
  warning: "border-warning/30 bg-warning-soft text-warning-ink",
  danger: "border-danger/25 bg-danger-soft text-danger-ink",
  info: "border-info/25 bg-info-soft text-info-ink",
  ai: "border-ai/25 bg-ai-soft text-ai-ink",
};

interface BadgeProps {
  tone?: BadgeTone;
  /** Colored dot before the label (CSS color). */
  dot?: string;
  icon?: ReactNode;
  size?: "sm" | "md";
  className?: string;
  children: ReactNode;
}

export function Badge({ tone = "neutral", dot, icon, size = "sm", className, children }: BadgeProps) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full border font-semibold whitespace-nowrap",
        size === "sm" ? "px-2 py-0.5 text-[0.6875rem]" : "px-2.5 py-1 text-xs",
        TONES[tone],
        className,
      )}
    >
      {dot && <span className="size-1.5 rounded-full" style={{ background: dot }} aria-hidden />}
      {icon}
      {children}
    </span>
  );
}

/** "Soon" marker for modules planned in a later phase. */
export function SoonBadge({ className }: { className?: string }) {
  return (
    <span className={cn("rounded-full border border-line px-1.5 py-px text-[0.625rem] font-semibold tracking-wide text-fg-subtle uppercase", className)}>
      Soon
    </span>
  );
}

export function AiBadge({ children = "AI" }: { children?: ReactNode }) {
  return (
    <Badge tone="ai" icon={<Sparkles className="size-3" aria-hidden />}>
      {children}
    </Badge>
  );
}

/** Application status: the dot carries identity (matches charts), the text carries meaning. */
export function StatusBadge({ status }: { status: ApplicationStatus }) {
  const meta = STATUS_META[status];
  return (
    <Badge tone="neutral" dot={meta.color} size="md" className="bg-surface">
      {meta.label}
    </Badge>
  );
}

/** AI match score with a pass/fail icon against the job threshold. */
export function ScoreBadge({ score, threshold }: { score: number | null; threshold: number }) {
  if (score === null) {
    return (
      <div className="flex min-w-[4.5rem] flex-col items-center rounded-xl border border-dashed border-line-strong px-3 py-2 text-center">
        <span className="text-base leading-tight font-bold text-fg-subtle">—</span>
        <span className="text-[0.625rem] font-semibold tracking-wide text-fg-subtle uppercase">AI pending</span>
      </div>
    );
  }
  const pass = score >= threshold;
  return (
    <div
      className={cn(
        "flex min-w-[4.5rem] flex-col items-center rounded-xl border px-3 py-1.5 text-center",
        pass ? "border-success/30 bg-success-soft" : "border-danger/30 bg-danger-soft",
      )}
      title={`Pass threshold ${threshold}%`}
    >
      <span className="text-xl leading-tight font-bold tracking-tight text-fg tabular-nums">{Math.round(score)}%</span>
      <span
        className={cn(
          "inline-flex items-center gap-0.5 text-[0.625rem] font-semibold tracking-wide uppercase",
          pass ? "text-success-ink" : "text-danger-ink",
        )}
      >
        {pass ? <Check className="size-3" strokeWidth={3} aria-hidden /> : <X className="size-3" strokeWidth={3} aria-hidden />}
        {pass ? "Match" : "Below"}
      </span>
    </div>
  );
}
