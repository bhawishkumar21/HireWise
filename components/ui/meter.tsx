import type { ReactNode } from "react";
import { cn } from "@/lib/cn";

interface MeterProps {
  label: ReactNode;
  /** 0–100 */
  value: number;
  /** Secondary text after the label, e.g. "mandatory · 25% weight". */
  tag?: ReactNode;
  /** Leading marker, e.g. a found / missing icon. */
  marker?: ReactNode;
  tone?: "brand" | "ai";
}

/** Labelled horizontal progress bar for a single 0–100 value. */
export function Meter({ label, value, tag, marker, tone = "brand" }: MeterProps) {
  const pct = Math.max(0, Math.min(100, value));
  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex items-baseline gap-2 text-sm">
        {marker}
        <span className="font-medium text-fg">{label}</span>
        {tag && <span className="text-xs text-fg-subtle">{tag}</span>}
        <span className="ml-auto font-semibold text-fg tabular-nums">{Math.round(value)}%</span>
      </div>
      <div
        className="h-1.5 overflow-hidden rounded-full bg-subtle"
        role="meter"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(pct)}
        aria-label={typeof label === "string" ? label : undefined}
      >
        <div
          className={cn("bar-grow-x h-full rounded-full transition-[width] duration-500", tone === "ai" ? "bg-[linear-gradient(90deg,var(--ai),color-mix(in_srgb,var(--ai)_60%,var(--brand)))]" : "bg-[linear-gradient(90deg,var(--brand),var(--ai))]")}
          style={{ width: `${pct}%` }}
        />
      </div>
    </div>
  );
}
