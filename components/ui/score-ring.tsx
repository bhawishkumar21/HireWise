import { cn } from "@/lib/cn";

interface ScoreRingProps {
  /** 0–100 */
  value: number;
  size?: number;
  stroke?: number;
  label?: string;
  tone?: "brand" | "ai";
  className?: string;
}

/** Circular single-value gauge for a match score. */
export function ScoreRing({ value, size = 72, stroke = 7, label = "match", tone = "brand", className }: ScoreRingProps) {
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const pct = Math.max(0, Math.min(100, value));

  return (
    <div className={cn("relative inline-flex shrink-0", className)} style={{ width: size, height: size }}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="-rotate-90" role="img" aria-label={`${Math.round(pct)}% ${label}`}>
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--subtle)" strokeWidth={stroke} />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke={tone === "ai" ? "var(--ai)" : "var(--brand)"}
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={`${(pct / 100) * c} ${c}`}
        />
      </svg>
      <span className="absolute inset-0 flex flex-col items-center justify-center leading-none">
        <span className="text-[1.05em] font-bold tracking-tight text-fg tabular-nums" style={{ fontSize: size * 0.24 }}>
          {Math.round(pct)}
          <span className="text-[0.6em] text-fg-subtle">%</span>
        </span>
        <span className="mt-0.5 text-[0.625rem] font-semibold tracking-wide text-fg-subtle uppercase">{label}</span>
      </span>
    </div>
  );
}
