import { TrendingDown, TrendingUp, type LucideIcon } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { cn } from "@/lib/cn";
import { CountUp } from "./count-up";

export interface StatTrend {
  /** Count in the current window (e.g. last 7 days). */
  current: number;
  /** Count in the previous window; omit when there is no history to compare. */
  previous?: number;
  /** e.g. "this week" */
  label: string;
}

interface StatCardProps {
  label: string;
  value: number;
  icon: LucideIcon;
  /** Icon tile colour. */
  tone?: "brand" | "ai" | "success" | "danger" | "info" | "warning";
  trend?: StatTrend;
  hint?: ReactNode;
  href?: string;
}

/** Soft light behind the number, keyed to the tile's tone. */
const GLOW: Record<NonNullable<StatCardProps["tone"]>, string> = {
  brand: "var(--brand)",
  ai: "var(--ai)",
  success: "var(--success)",
  danger: "var(--danger)",
  info: "var(--info)",
  warning: "var(--warning)",
};

const TONE: Record<NonNullable<StatCardProps["tone"]>, string> = {
  brand: "border-brand/20 bg-brand-soft text-brand-ink",
  ai: "border-ai/25 bg-ai-soft text-ai-ink",
  success: "border-success/25 bg-success-soft text-success-ink",
  danger: "border-danger/25 bg-danger-soft text-danger-ink",
  info: "border-info/25 bg-info-soft text-info-ink",
  warning: "border-warning/30 bg-warning-soft text-warning-ink",
};

/** KPI tile: label, big number, optional real-data trend line. */
export function StatCard({ label, value, icon: Icon, tone = "brand", trend, hint, href }: StatCardProps) {
  const body = (
    <>
      <div className="flex items-start justify-between gap-3">
        <p className="text-[0.8125rem] font-semibold text-fg-muted">{label}</p>
        <span className={cn("inline-flex size-9 shrink-0 items-center justify-center rounded-lg border", TONE[tone])}>
          <Icon className="size-[18px]" aria-hidden />
        </span>
      </div>
      <p className="font-display mt-2 text-[2rem] leading-none font-semibold tracking-[-0.03em] text-fg tabular-nums">
        <CountUp value={value} />
      </p>
      <div className="mt-3 min-h-5 text-xs text-fg-subtle">{trend ? <TrendLine trend={trend} /> : hint}</div>
    </>
  );

  // A faint tone-coloured glow sits in the top-right corner of every tile.
  const glow = (
    <span
      className="pointer-events-none absolute -top-16 -right-16 size-40 rounded-full opacity-[calc(0.22*var(--atmosphere))] blur-2xl"
      style={{ background: GLOW[tone] }}
      aria-hidden
    />
  );
  const cls = "surface-card relative isolate flex flex-col overflow-hidden rounded-2xl p-5";
  if (href) {
    return (
      <Link href={href} className={cn(cls, "lift")}>
        {glow}
        {body}
      </Link>
    );
  }
  return (
    <div className={cls}>
      {glow}
      {body}
    </div>
  );
}

function TrendLine({ trend }: { trend: StatTrend }) {
  const { current, previous, label } = trend;
  const hasHistory = previous !== undefined && previous > 0;
  const delta = hasHistory ? Math.round(((current - previous) / previous) * 100) : null;

  return (
    <span className="inline-flex flex-wrap items-center gap-x-2 gap-y-1">
      <span>
        <span className="font-semibold text-fg tabular-nums">+{current.toLocaleString("en")}</span> {label}
      </span>
      {delta !== null && (
        <span
          className={cn(
            "inline-flex items-center gap-0.5 rounded-full px-1.5 py-px font-semibold tabular-nums",
            delta >= 0 ? "bg-success-soft text-success-ink" : "bg-danger-soft text-danger-ink",
          )}
          title={`vs. ${previous} the week before`}
        >
          {delta >= 0 ? <TrendingUp className="size-3" aria-hidden /> : <TrendingDown className="size-3" aria-hidden />}
          {delta >= 0 ? "+" : ""}
          {delta}%<span className="sr-only"> compared with the previous week</span>
        </span>
      )}
    </span>
  );
}
