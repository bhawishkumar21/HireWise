"use client";

import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { Database, FileSpreadsheet, FileText, Mail, Sheet, Sparkles, Video, Workflow, type LucideIcon } from "lucide-react";
import { useLayoutEffect, useRef, useState, type CSSProperties } from "react";

/*
 * Integrations on a turning arc (inspired by a rotating tool wheel, rebuilt
 * for HireWise). Only services HireWise really uses are listed; marks are
 * generic icons, not third-party logos.
 *
 * Motion (gsap-web, 60fps-animation):
 *  - One number, `pos`, says which tile sits at the top of the arc. Every tile
 *    is placed from it with transform + opacity only.
 *  - Scrolling through the section turns the wheel (ScrollTrigger progress →
 *    pos, smoothed by a short tween). Clicking a tile turns it to the top.
 *  - The caption under the arc follows the tile at the top (aria-live).
 *  - Reduced motion: the wheel never moves with scroll; choosing a tile
 *    places it instantly.
 * Keyboard: tiles are buttons in reading order; Left/Right move between them.
 */

interface Tool {
  name: string;
  body: string;
  icon: LucideIcon;
  tone: string;
}

const TOOLS: Tool[] = [
  { name: "PDF and Word resumes", body: "Candidates upload a PDF or DOCX; it becomes a structured profile.", icon: FileText, tone: "var(--pink)" },
  { name: "Google Gemini", body: "Reads every resume and explains each match against the job.", icon: Sparkles, tone: "var(--ai)" },
  { name: "Supabase", body: "Postgres, sign-in and file storage, guarded by row-level security.", icon: Database, tone: "var(--brand)" },
  { name: "n8n", body: "One workflow delivers every notification HireWise sends.", icon: Workflow, tone: "var(--pink)" },
  { name: "Gmail", body: "Interview invitations, changes and decisions reach inboxes.", icon: Mail, tone: "var(--ai)" },
  { name: "Google Sheets", body: "Hiring records are kept in sync in a sheet for HR.", icon: Sheet, tone: "var(--brand)" },
  { name: "Video meetings", body: "Add a Google Meet, Zoom or Teams link to any interview.", icon: Video, tone: "var(--pink)" },
  { name: "CSV reports", body: "Pipeline, interview and hiring reports export to CSV.", icon: FileSpreadsheet, tone: "var(--ai)" },
];

const START = 2;
const GAP = 132; // px between tile centres along the arc

function place(i: number, pos: number, radius: number) {
  const theta = ((i - pos) * GAP) / radius; // radians
  const x = Math.sin(theta) * radius;
  const y = radius - Math.cos(theta) * radius;
  const fade = Math.max(0, 1 - Math.abs(theta) / 1.25);
  const near = Math.max(0, 1 - Math.abs(i - pos));
  return {
    transform: `translate3d(${x.toFixed(2)}px, ${y.toFixed(2)}px, 0) rotate(${((theta * 180) / Math.PI) * 0.85}deg) scale(${(0.92 + near * 0.16).toFixed(3)})`,
    opacity: fade,
  };
}

export function IntegrationArc() {
  const stageRef = useRef<HTMLDivElement>(null);
  const tilesRef = useRef<(HTMLButtonElement | null)[]>([]);
  const api = useRef<{ go: (i: number) => void } | null>(null);
  const [active, setActive] = useState(START);

  useLayoutEffect(() => {
    const stage = stageRef.current;
    if (!stage) return;
    gsap.registerPlugin(ScrollTrigger);

    const state = { pos: START };
    let radius = 560;
    let shown = START;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    const render = () => {
      tilesRef.current.forEach((el, i) => {
        if (!el) return;
        const p = place(i, state.pos, radius);
        el.style.transform = p.transform;
        el.style.opacity = String(p.opacity);
        el.style.visibility = p.opacity < 0.02 ? "hidden" : "visible";
      });
      const idx = Math.round(state.pos);
      if (idx !== shown) {
        shown = idx;
        setActive(idx);
      }
    };
    const measure = () => {
      radius = Math.max(340, Math.min(stage.clientWidth * 0.82, 820));
      render();
    };

    const goTo = (target: number, duration: number) => {
      gsap.to(state, { pos: target, duration: reduce ? 0 : duration, ease: "power3.out", overwrite: true, onUpdate: render, onComplete: render });
    };
    api.current = { go: (i) => goTo(i, 0.8) };

    const ro = new ResizeObserver(measure);
    ro.observe(stage);
    measure();

    let st: ScrollTrigger | null = null;
    if (!reduce) {
      st = ScrollTrigger.create({
        trigger: stage,
        start: "top 85%",
        end: "bottom 15%",
        onUpdate: (self) => goTo(self.progress * (TOOLS.length - 1), 0.7),
      });
    }

    return () => {
      ro.disconnect();
      st?.kill();
      gsap.killTweensOf(state);
      api.current = null;
    };
  }, []);

  const onKey = (e: React.KeyboardEvent, i: number) => {
    const next = e.key === "ArrowRight" ? i + 1 : e.key === "ArrowLeft" ? i - 1 : e.key === "Home" ? 0 : e.key === "End" ? TOOLS.length - 1 : null;
    if (next === null || next < 0 || next >= TOOLS.length) return;
    e.preventDefault();
    tilesRef.current[next]?.focus();
    api.current?.go(next);
  };

  const current = TOOLS[active] ?? TOOLS[START]!;

  return (
    <div className="flex flex-col items-center">
      <div ref={stageRef} className="relative h-[15rem] w-full overflow-hidden sm:h-[17rem]">
        <span className="pointer-events-none absolute top-[3.25rem] left-1/2 size-[30rem] -translate-x-1/2 rounded-full bg-[radial-gradient(closest-side,color-mix(in_srgb,var(--brand)_14%,transparent),transparent)]" aria-hidden />
        {TOOLS.map((t, i) => {
          const p = place(i, START, 560);
          const on = i === active;
          return (
            <button
              key={t.name}
              ref={(el) => {
                tilesRef.current[i] = el;
              }}
              type="button"
              aria-label={t.name}
              aria-pressed={on}
              onClick={() => api.current?.go(i)}
              onKeyDown={(e) => onKey(e, i)}
              className="absolute top-8 left-1/2 -ml-11 inline-flex size-[5.5rem] cursor-pointer items-center justify-center rounded-[1.6rem] border bg-surface will-change-transform sm:-ml-12 sm:size-24"
              style={
                {
                  transform: p.transform,
                  opacity: p.opacity,
                  borderColor: on ? `color-mix(in srgb, ${t.tone} 45%, var(--line))` : "var(--line)",
                  boxShadow: on ? `0 18px 40px -16px color-mix(in srgb, ${t.tone} 60%, transparent), var(--shadow-md)` : "var(--shadow-md)",
                  transition: "border-color 300ms ease, box-shadow 300ms ease",
                } as CSSProperties
              }
            >
              <span
                className="inline-flex size-12 items-center justify-center rounded-2xl"
                style={{ background: `color-mix(in srgb, ${t.tone} 13%, var(--surface))`, color: t.tone }}
              >
                <t.icon className="size-6" strokeWidth={1.8} aria-hidden />
              </span>
            </button>
          );
        })}
      </div>
      <div aria-live="polite" className="-mt-4 min-h-[4.5rem] max-w-sm px-4 text-center">
        <p className="font-display text-lg font-bold tracking-[-0.02em] text-fg">{current.name}</p>
        <p className="mt-1 text-sm text-fg-muted">{current.body}</p>
      </div>
    </div>
  );
}
