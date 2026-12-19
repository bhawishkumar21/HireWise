"use client";

import gsap from "gsap";
import { useEffect, useId, useRef } from "react";
import { cn } from "@/lib/cn";

/*
 * Radial HUD gauge (profile completion and other 0–100 values).
 *
 * Layers, outside in (viewBox 240 × 240):
 *   1. hairline rim with 72 radial ticks; ticks light up behind the sweep
 *      (a mask driven by the same dash offset as the main arc);
 *      two small nodes ride the rim and travel with the sweep;
 *   2. a segment ring, one segment per real item (`segments`): done items
 *      glow in the brand ramp, open items stay dim;
 *   3. the main arc: purple → blue → pink, with a soft glow and a bright
 *      leading node at its tip;
 *   4. a dashed inner ring that turns a quarter as the value changes.
 *
 * Behaviour:
 *  - The server renders the final state (no hydration mismatch, correct
 *    without JavaScript). On mount the sweep runs from 0; when `value`
 *    changes (router.refresh() after a save) it runs from the previous value.
 *  - GSAP tweens one number and writes SVG attributes and the numeral's text
 *    node directly; nothing loops, everything settles.
 *  - Reduced motion: final state at once.
 *  - role="progressbar" with the real value; the SVG is decorative.
 */

const C = 120;
const R_ARC = 84;
const R_SEG = 99;
const R_TICK_IN = 106;
const R_TICK_OUT = 112;
const R_RIM = 116;
const R_INNER = 70;
const ARC_LEN = 2 * Math.PI * R_ARC;
const MASK_R = (R_TICK_IN + R_TICK_OUT + 2) / 2;
const MASK_LEN = 2 * Math.PI * MASK_R;

function polar(r: number, turn: number) {
  const a = turn * 2 * Math.PI;
  return { x: C + r * Math.cos(a), y: C + r * Math.sin(a) };
}

function arcPath(r: number, from: number, to: number) {
  const a = polar(r, from);
  const b = polar(r, to);
  const large = to - from > 0.5 ? 1 : 0;
  return `M ${a.x.toFixed(2)} ${a.y.toFixed(2)} A ${r} ${r} 0 ${large} 1 ${b.x.toFixed(2)} ${b.y.toFixed(2)}`;
}

const SEG_COLORS = ["var(--tone-1)", "var(--tone-4)", "var(--tone-2)", "var(--tone-3)"];

export function HudGauge({
  value,
  segments,
  size = 200,
  label = "Profile completion",
  caption,
  className,
}: {
  value: number;
  /** One entry per item; true = done. Drawn as the segment ring. */
  segments?: boolean[];
  size?: number;
  label?: string;
  /** Small line under the numeral, e.g. "7 of 9 done". */
  caption?: string;
  className?: string;
}) {
  const pct = Math.max(0, Math.min(100, Math.round(value)));
  const uid = useId().replace(/:/g, "");
  const svgRef = useRef<SVGSVGElement>(null);
  const numRef = useRef<HTMLSpanElement>(null);
  const prev = useRef<number | null>(null);

  useEffect(() => {
    const svg = svgRef.current;
    const num = numRef.current;
    if (!svg || !num) return;
    const arcs = svg.querySelectorAll<SVGCircleElement>("[data-arc]");
    const mask = svg.querySelector<SVGCircleElement>("[data-mask]");
    const tip = svg.querySelector<SVGGElement>("[data-tip]");
    const riders = svg.querySelector<SVGGElement>("[data-riders]");
    const inner = svg.querySelector<SVGCircleElement>("[data-inner]");
    const segs = svg.querySelectorAll<SVGPathElement>("[data-seg-on]");

    const first = prev.current === null;
    const from = prev.current ?? 0;
    prev.current = pct;
    if (from === pct || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    const draw = (v: number) => {
      const t = v / 100;
      arcs.forEach((a) => a.setAttribute("stroke-dashoffset", String(ARC_LEN * (1 - t))));
      mask?.setAttribute("stroke-dashoffset", String(MASK_LEN * (1 - t)));
      const p = polar(R_ARC, t);
      tip?.setAttribute("transform", `translate(${p.x.toFixed(2)} ${p.y.toFixed(2)})`);
      tip?.setAttribute("opacity", t > 0.005 ? "1" : "0");
      riders?.setAttribute("transform", `rotate(${(t * 360).toFixed(2)} ${C} ${C})`);
      inner?.setAttribute("transform", `rotate(${(t * 90).toFixed(2)} ${C} ${C})`);
      num.textContent = String(Math.round(v));
    };

    const state = { v: from };
    draw(from);
    const tl = gsap.timeline();
    tl.to(state, { v: pct, duration: first ? 1.6 : 0.9, delay: first ? 0.2 : 0, ease: "power3.out", onUpdate: () => draw(state.v) });
    if (first && segs.length) {
      tl.fromTo(segs, { opacity: 0 }, { opacity: 1, duration: 0.35, stagger: 0.07, ease: "power1.out" }, 0.35);
    }
    return () => {
      tl.kill();
      gsap.set(segs, { clearProps: "opacity" });
      draw(pct);
    };
  }, [pct]);

  const t = pct / 100;
  const tipAt = polar(R_ARC, t);
  const n = segments?.length ?? 0;
  const gap = n > 0 ? 0.012 : 0;

  return (
    <div
      role="progressbar"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={pct}
      aria-valuetext={caption ? `${pct}%, ${caption}` : `${pct}%`}
      aria-label={label}
      className={cn("relative inline-flex shrink-0 items-center justify-center", className)}
      style={{ width: size, height: size }}
    >
      <svg ref={svgRef} viewBox="0 0 240 240" width={size} height={size} className="absolute inset-0 -rotate-90 overflow-visible" aria-hidden>
        <defs>
          <linearGradient id={`hg-${uid}`} x1="1" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="var(--tone-1)" />
            <stop offset="0.55" stopColor="var(--tone-2)" />
            <stop offset="1" stopColor="var(--tone-3)" />
          </linearGradient>
          <filter id={`hb-${uid}`} x="-30%" y="-30%" width="160%" height="160%">
            <feGaussianBlur stdDeviation="5" />
          </filter>
          <mask id={`hm-${uid}`} maskUnits="userSpaceOnUse" x="0" y="0" width="240" height="240">
            <circle
              data-mask
              cx={C}
              cy={C}
              r={MASK_R}
              fill="none"
              stroke="#fff"
              strokeWidth={R_TICK_OUT - R_TICK_IN + 6}
              strokeDasharray={MASK_LEN}
              strokeDashoffset={MASK_LEN * (1 - t)}
            />
          </mask>
        </defs>

        {/* 1 — rim, ticks (dim + lit), riders */}
        <circle cx={C} cy={C} r={R_RIM} fill="none" stroke="var(--line-strong)" strokeWidth={0.75} opacity={0.8} />
        <g stroke="var(--line-strong)" strokeWidth={1.2} strokeLinecap="round" opacity={0.75}>
          <Ticks />
        </g>
        <g stroke={`url(#hg-${uid})`} strokeWidth={1.6} strokeLinecap="round" mask={`url(#hm-${uid})`}>
          <Ticks />
        </g>
        <g data-riders transform={`rotate(${t * 360} ${C} ${C})`}>
          <circle cx={C + R_RIM} cy={C} r={2.6} fill="var(--tone-3)" />
          <circle cx={C - R_RIM} cy={C} r={2} fill="var(--tone-2)" />
        </g>

        {/* 2 — item segments */}
        {n > 0 &&
          segments!.map((on, i) => {
            const from = i / n + gap;
            const to = (i + 1) / n - gap;
            const d = arcPath(R_SEG, from, to);
            return on ? (
              <path key={i} data-seg-on d={d} fill="none" stroke={SEG_COLORS[i % SEG_COLORS.length]} strokeWidth={4} strokeLinecap="round" />
            ) : (
              <path key={i} d={d} fill="none" stroke="var(--line-strong)" strokeWidth={4} strokeLinecap="round" strokeDasharray="1.5 4" opacity={0.9} />
            );
          })}

        {/* 3 — track, glow, arc, tip */}
        <circle cx={C} cy={C} r={R_ARC} fill="none" stroke="var(--subtle)" strokeWidth={9} />
        <circle
          data-arc
          cx={C}
          cy={C}
          r={R_ARC}
          fill="none"
          stroke={`url(#hg-${uid})`}
          strokeWidth={12}
          strokeLinecap="round"
          strokeDasharray={ARC_LEN}
          strokeDashoffset={ARC_LEN * (1 - t)}
          filter={`url(#hb-${uid})`}
          opacity={pct === 0 ? 0 : 0.55}
        />
        <circle
          data-arc
          cx={C}
          cy={C}
          r={R_ARC}
          fill="none"
          stroke={`url(#hg-${uid})`}
          strokeWidth={9}
          strokeLinecap="round"
          strokeDasharray={ARC_LEN}
          strokeDashoffset={ARC_LEN * (1 - t)}
          opacity={pct === 0 ? 0 : 1}
        />
        <g data-tip transform={`translate(${tipAt.x} ${tipAt.y})`} opacity={pct === 0 ? 0 : 1}>
          <circle r={9} fill="var(--tone-3)" opacity={0.28} />
          <circle r={4.2} fill="#fff" stroke="var(--tone-3)" strokeWidth={1.6} />
        </g>

        {/* 4 — inner dashed ring */}
        <circle data-inner cx={C} cy={C} r={R_INNER} fill="none" stroke="var(--line-strong)" strokeWidth={1} strokeDasharray="1 5" transform={`rotate(${t * 90} ${C} ${C})`} />
      </svg>

      <span className="relative flex flex-col items-center leading-none">
        <span className="font-mono text-[0.5625rem] font-semibold tracking-[0.22em] text-fg-subtle uppercase" style={{ fontSize: Math.max(8, size * 0.045) }}>
          {label.split(" ")[0]}
        </span>
        <span className="mt-1 font-display font-bold tracking-[-0.05em] text-fg tabular-nums" style={{ fontSize: size * 0.24 }}>
          <span ref={numRef}>{pct}</span>
          <span className="ml-0.5 align-top text-[0.42em] font-semibold text-fg-muted">%</span>
        </span>
        {caption && (
          <span className={cn("mt-1.5 font-semibold", pct === 100 ? "text-success-ink" : "text-fg-muted")} style={{ fontSize: Math.max(10, size * 0.055) }}>
            {pct === 100 ? "All done" : caption}
          </span>
        )}
      </span>
    </div>
  );
}

function Ticks() {
  return (
    <>
      {Array.from({ length: 72 }, (_, i) => {
        const turn = i / 72;
        const major = i % 6 === 0;
        const a = polar(major ? R_TICK_IN - 3 : R_TICK_IN, turn);
        const b = polar(R_TICK_OUT, turn);
        return <line key={i} x1={a.x.toFixed(2)} y1={a.y.toFixed(2)} x2={b.x.toFixed(2)} y2={b.y.toFixed(2)} />;
      })}
    </>
  );
}
