"use client";

import { useId, useState } from "react";
import { cn } from "@/lib/cn";
import { formatPercent } from "@/lib/format";

export interface DonutSlice {
  key: string;
  label: string;
  value: number;
  /** CSS color, normally a `var(--series-n)` slot so it follows the theme. */
  color: string;
}

interface DonutChartProps {
  title: string;
  subtitle?: string;
  data: DonutSlice[];
  /** Word under the centre number, e.g. "applicants". */
  unit: string;
  emptyText?: string;
  /** Show raw values in the legend (false = percentages only). */
  showValues?: boolean;
  size?: number;
  /** Render without the card surface (when already inside a card). */
  bare?: boolean;
  /** Always put the legend under the chart (for narrow containers). */
  stacked?: boolean;
}

const GAP_PX = 2.5;

/**
 * Lightweight SVG donut. Hovering/focusing a slice or legend row highlights it
 * and swaps the centre readout to that slice. The legend doubles as the
 * accessible table view (label, value, share) so identity is never color-only.
 */
export function DonutChart({
  title,
  subtitle,
  data,
  unit,
  emptyText = "No data yet",
  showValues = true,
  size = 168,
  bare = false,
  stacked = false,
}: DonutChartProps) {
  const [active, setActive] = useState<string | null>(null);
  const titleId = useId();

  const slices = data.filter((d) => d.value > 0);
  const total = slices.reduce((s, d) => s + d.value, 0);
  const activeSlice = slices.find((s) => s.key === active) ?? null;

  const r = size / 2;
  const outer = r - 2;
  const inner = outer * 0.66;
  const gapAngle = slices.length > 1 ? GAP_PX / outer : 0;

  const arcs = slices.map((s, i) => {
    const before = slices.slice(0, i).reduce((sum, d) => sum + d.value, 0);
    const offset = (before / total) * Math.PI * 2;
    const sweep = (s.value / total) * Math.PI * 2;
    const start = offset + gapAngle / 2;
    const end = offset + sweep - gapAngle / 2;
    return { ...s, path: annularSector(r, r, outer, inner, start, Math.max(end, start + 0.001)) };
  });

  return (
    <figure
      className={cn("flex flex-col gap-4", !bare && "rounded-2xl border border-line bg-surface p-5 shadow-sm sm:p-6")}
      aria-labelledby={titleId}
    >
      <figcaption>
        <h3 id={titleId} className="text-[0.9375rem] font-semibold text-fg">
          {title}
        </h3>
        {subtitle && <p className="mt-0.5 text-[0.8125rem] text-fg-muted">{subtitle}</p>}
      </figcaption>

      {total === 0 ? (
        <div className="flex flex-1 flex-col items-center justify-center gap-3 py-6 text-sm text-fg-subtle">
          <svg width={size * 0.7} height={size * 0.7} viewBox={`0 0 ${size} ${size}`} aria-hidden>
            <circle cx={r} cy={r} r={(outer + inner) / 2} fill="none" stroke="var(--subtle)" strokeWidth={outer - inner} />
          </svg>
          {emptyText}
        </div>
      ) : (
        <div className={cn("flex flex-col items-center gap-5", !stacked && "sm:flex-row sm:items-center")}>
          <div className="relative shrink-0 motion-safe:animate-[fade_0.7s_ease-out]" style={{ width: size, height: size }}>
            <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} role="img" aria-label={`${title}: ${slices.map((s) => `${s.label} ${s.value}`).join(", ")}`}>
              {arcs.map((a) => (
                <path
                  key={a.key}
                  d={a.path}
                  style={{ fill: a.color }}
                  stroke={a.color}
                  strokeWidth={1}
                  strokeLinejoin="round"
                  className="cursor-pointer transition-opacity duration-150"
                  opacity={active && active !== a.key ? 0.28 : 1}
                  onMouseEnter={() => setActive(a.key)}
                  onMouseLeave={() => setActive(null)}
                />
              ))}
            </svg>
            <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center" aria-live="polite">
              <span className={cn("leading-none font-bold tracking-tight text-fg tabular-nums", size < 140 ? "text-lg" : "text-2xl")}>
                {activeSlice ? (showValues ? activeSlice.value : formatPercent((activeSlice.value / total) * 100)) : showValues ? total : "100%"}
              </span>
              <span className="mt-1 max-w-[70%] truncate text-[0.6875rem] font-medium text-fg-subtle">
                {activeSlice
                  ? showValues
                    ? `${activeSlice.label} · ${formatPercent((activeSlice.value / total) * 100)}`
                    : activeSlice.label
                  : unit}
              </span>
            </div>
          </div>

          <ul className={cn("flex w-full min-w-0 flex-col gap-1 text-sm", !stacked && "sm:w-auto sm:flex-1")}>
            {slices.map((s) => (
              <li key={s.key}>
                <button
                  type="button"
                  onMouseEnter={() => setActive(s.key)}
                  onMouseLeave={() => setActive(null)}
                  onFocus={() => setActive(s.key)}
                  onBlur={() => setActive(null)}
                  className={cn("flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left transition-colors", active === s.key ? "bg-subtle" : "hover:bg-subtle/60")}
                >
                  <span className="size-2.5 shrink-0 rounded-[3px]" style={{ background: s.color }} aria-hidden />
                  <span className="flex-1 truncate text-fg-muted">{s.label}</span>
                  {showValues && <span className="font-semibold text-fg tabular-nums">{s.value}</span>}
                  <span className="w-12 text-right text-xs text-fg-subtle tabular-nums">
                    {formatPercent((s.value / total) * 100)}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </figure>
  );
}

/** Path for a ring segment; angles in radians, clockwise from 12 o'clock. */
function annularSector(cx: number, cy: number, ro: number, ri: number, a0: number, a1: number): string {
  // A single 100% slice: draw two half-arcs so the path doesn't collapse.
  if (a1 - a0 >= Math.PI * 2 - 0.0001) {
    return [
      `M ${cx} ${cy - ro}`,
      `A ${ro} ${ro} 0 1 1 ${cx} ${cy + ro}`,
      `A ${ro} ${ro} 0 1 1 ${cx} ${cy - ro}`,
      `M ${cx} ${cy - ri}`,
      `A ${ri} ${ri} 0 1 0 ${cx} ${cy + ri}`,
      `A ${ri} ${ri} 0 1 0 ${cx} ${cy - ri}`,
      "Z",
    ].join(" ");
  }
  const pt = (rad: number, a: number) => `${(cx + rad * Math.sin(a)).toFixed(3)} ${(cy - rad * Math.cos(a)).toFixed(3)}`;
  const large = a1 - a0 > Math.PI ? 1 : 0;
  return [
    `M ${pt(ro, a0)}`,
    `A ${ro} ${ro} 0 ${large} 1 ${pt(ro, a1)}`,
    `L ${pt(ri, a1)}`,
    `A ${ri} ${ri} 0 ${large} 0 ${pt(ri, a0)}`,
    "Z",
  ].join(" ");
}
