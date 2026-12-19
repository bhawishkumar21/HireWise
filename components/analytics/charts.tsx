import type { Bucket, FunnelStage } from "@/lib/analytics/queries";

const pct = (v: number | null) => (v === null ? "–" : `${Math.round(v * 100)}%`);

/**
 * Hiring funnel: one horizontal bar per stage, length = share of applications
 * received. Single series, so one hue and no legend; numbers are direct labels.
 */
export function FunnelChart({ stages, rejected, received }: { stages: FunnelStage[]; rejected: number; received: number }) {
  return (
    <figure className="flex flex-col gap-3">
      <ol className="flex flex-col gap-3">
        {stages.map((s, i) => {
          const prev = i > 0 ? stages[i - 1].count : null;
          const step = prev && s.count <= prev ? s.count / prev : null;
          return (
            <li key={s.key} className="group relative">
              <div className="mb-1 flex items-baseline justify-between gap-3 text-sm">
                <span className="font-semibold text-fg">{s.label}</span>
                <span className="text-fg-muted tabular-nums">
                  <strong className="font-semibold text-fg">{s.count.toLocaleString("en")}</strong>
                  {s.key !== "received" && <span className="ml-1.5 text-xs">({pct(s.ofReceived)} of received)</span>}
                </span>
              </div>
              <div className="h-3 w-full rounded-[4px] bg-subtle" aria-hidden>
                <div className="bar-grow-x h-3 rounded-[4px] bg-[var(--series-1)] transition-[width]" style={{ width: `${s.ofReceived === null ? 0 : Math.max(s.count ? 1.5 : 0, s.ofReceived * 100)}%` }} />
              </div>
              <p className="mt-1 text-xs text-fg-subtle">
                {s.hint}
                {i > 0 && step !== null && ` · ${pct(step)} of the previous stage`}
              </p>
            </li>
          );
        })}
      </ol>
      <figcaption className="border-t border-line pt-3 text-xs text-fg-muted">
        {received === 0 ? (
          "No applications were received in this period."
        ) : (
          <>
            <strong className="font-semibold text-fg tabular-nums">{rejected.toLocaleString("en")}</strong> of these {received.toLocaleString("en")} applications are currently rejected (they can be rejected at any stage).
          </>
        )}
      </figcaption>
    </figure>
  );
}

/** Applications per day/week/month. Bars with a hover/focus tooltip and a table view. */
export function ApplicationsChart({ buckets, unit }: { buckets: Bucket[]; unit: "day" | "week" | "month" }) {
  const max = Math.max(1, ...buckets.map((b) => b.count));
  const ticks = max <= 4 ? Array.from({ length: max + 1 }, (_, i) => i) : [0, Math.round(max / 2), max];
  const labelEvery = Math.max(1, Math.ceil(buckets.length / 6));
  const total = buckets.reduce((s, b) => s + b.count, 0);
  return (
    <figure className="flex flex-col gap-3">
      <div className="flex gap-2">
        {/* y axis */}
        <div className="relative h-44 w-6 shrink-0 text-right text-[0.6875rem] text-fg-subtle tabular-nums" aria-hidden>
          {ticks.map((t) => (
            <span key={t} className="absolute right-0 translate-y-1/2" style={{ bottom: `${(t / max) * 100}%` }}>
              {t}
            </span>
          ))}
        </div>
        <div className="relative min-w-0 flex-1">
          {/* recessive grid */}
          <div className="pointer-events-none absolute inset-x-0 top-0 h-44" aria-hidden>
            {ticks.map((t) => (
              <div key={t} className="absolute inset-x-0 border-t border-line/70" style={{ bottom: `${(t / max) * 100}%` }} />
            ))}
          </div>
          <ul className="relative flex h-44 items-end gap-[2px]" aria-label={`Applications per ${unit}`}>
            {buckets.map((b) => (
              <li key={b.key} className="group relative flex h-full min-w-0 flex-1 items-end justify-center">
                <button
                  type="button"
                  className="flex h-full w-full items-end justify-center rounded-sm outline-none focus-visible:ring-2 focus-visible:ring-brand"
                  aria-label={`${b.label}: ${b.count} application${b.count === 1 ? "" : "s"}`}
                >
                  <span
                    className="bar-grow-y block w-full max-w-8 rounded-t-[4px] bg-[var(--series-1)] transition-opacity group-hover:opacity-80"
                    style={{ height: b.count ? `${(b.count / max) * 100}%` : 0 }}
                  />
                </button>
                <span
                  role="tooltip"
                  className="pointer-events-none absolute bottom-full left-1/2 z-10 mb-1 hidden -translate-x-1/2 rounded-md border border-line bg-surface px-2 py-1 text-xs whitespace-nowrap text-fg shadow-md group-focus-within:block group-hover:block"
                >
                  <span className="text-fg-muted">{b.label}</span> · <strong className="tabular-nums">{b.count}</strong>
                </span>
              </li>
            ))}
          </ul>
          <div className="mt-1.5 flex gap-[2px] text-[0.6875rem] text-fg-subtle" aria-hidden>
            {buckets.map((b, i) => (
              <span key={b.key} className="min-w-0 flex-1 overflow-visible text-center whitespace-nowrap">
                {i % labelEvery === 0 ? b.label.replace("Week of ", "") : ""}
              </span>
            ))}
          </div>
        </div>
      </div>
      <figcaption className="text-xs text-fg-muted">
        {total === 0 ? "No applications in this period." : `${total.toLocaleString("en")} application${total === 1 ? "" : "s"}, grouped by ${unit}.`}
      </figcaption>
      <details className="text-sm">
        <summary className="cursor-pointer text-xs font-semibold text-brand-ink">Show as table</summary>
        <table className="mt-2 w-full text-left text-xs">
          <thead>
            <tr className="text-fg-subtle">
              <th className="py-1 font-semibold">{unit === "week" ? "Week starting" : unit === "month" ? "Month" : "Day"}</th>
              <th className="py-1 text-right font-semibold">Applications</th>
            </tr>
          </thead>
          <tbody>
            {buckets.map((b) => (
              <tr key={b.key} className="border-t border-line">
                <td className="py-1 text-fg">{b.label.replace("Week of ", "")}</td>
                <td className="py-1 text-right text-fg tabular-nums">{b.count}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </figure>
  );
}
