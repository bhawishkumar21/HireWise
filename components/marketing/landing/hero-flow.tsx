"use client";

import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { Check, FileText } from "lucide-react";
import { useLayoutEffect, useRef, type ReactNode } from "react";
import { cn } from "@/lib/cn";

/*
 * Hero visual — one candidate's journey through HireWise, drawn as a single
 * connected system rather than a set of floating cards:
 *
 *   01 A CV arrives        — a real-looking resume page is revealed through a
 *                            mask and tilts into place.
 *   02 It is read          — a scan line passes down the page; name, contact,
 *                            experience, education and skills are highlighted
 *                            and wired across into a structured profile.
 *   03 Matched to the job  — the skills flow into the job's requirements; each
 *                            is marked Present or Related (the verdicts HireWise
 *                            really uses: present / related / absent).
 *   04 The pipeline        — the candidate moves Applied → Screening →
 *                            Shortlisted → Interview, with Selected still ahead
 *                            (real HireWise application statuses).
 *
 * Illustration with sample data (stated on the frame). The figure has a text
 * alternative; the drawing itself is aria-hidden.
 *
 * Motion (gsap-web + 60fps-animation): one GSAP timeline on load (~6 s), then
 * it rests — nothing loops. Wires are SVG paths measured from the layout
 * (recomputed on resize) and drawn with stroke-dashoffset; a short glowing
 * pulse travels along each one. Everything else is transform/opacity (plus a
 * one-off clip-path reveals on the page and the profile values). While the hero scrolls away the whole
 * frame tips back slightly (scrubbed).
 *
 * Staging without a flash, however late hydration is:
 *  - The page itself enters with CSS (landing.css: a clip-path mask reveal
 *    and a tilt), so the first thing a visitor sees never waits for JS.
 *  - The later stages' start states are CSS too, applied only under the
 *    inline motion flag (html.hw-anim, set by the marketing layout). GSAP then
 *    continues from exactly those states whenever it hydrates.
 *  - Reduced motion or no JavaScript: no flag, so the server-rendered,
 *    finished picture is shown as is.
 */

const FIELDS = ["name", "contact", "exp", "edu", "skills"] as const;
type Field = (typeof FIELDS)[number];

const PROFILE: { key: Field; label: string; value: ReactNode }[] = [
  { key: "name", label: "name", value: "Amina Rahman" },
  { key: "contact", label: "contact", value: "amina@example.com" },
  { key: "exp", label: "experience", value: "2 roles · 5 yrs" },
  { key: "edu", label: "education", value: "BS Computer Science" },
  {
    key: "skills",
    label: "skills",
    value: (
      <span className="flex flex-wrap gap-1">
        {["React", "TypeScript", "Next.js"].map((s) => (
          <span key={s} className="rounded-md bg-brand-soft px-1.5 py-px text-[0.625rem] font-semibold text-brand-ink">
            {s}
          </span>
        ))}
        <span className="rounded-md bg-subtle px-1.5 py-px text-[0.625rem] font-semibold text-fg-muted">+2</span>
      </span>
    ),
  },
];

const REQS = [
  { name: "React", need: "required", verdict: "present" },
  { name: "TypeScript", need: "required", verdict: "present" },
  { name: "GraphQL", need: "optional", verdict: "related" },
  { name: "3+ years experience", need: "required", verdict: "present" },
] as const;

const STAGES = ["Applied", "Screening", "Shortlisted", "Interview", "Selected"];
const REACHED = 3; // the sample candidate is at Interview

const WIRES = [...FIELDS.map((f) => `f-${f}`), "skills-match", "match-rail"];

function Caption({ n, children }: { n: string; children: ReactNode }) {
  return (
    <p className="flex items-center gap-2 font-mono text-[0.5625rem] font-semibold tracking-[0.16em] text-fg-subtle uppercase">
      <span className="text-brand-ink">{n}</span>
      {children}
    </p>
  );
}

function Mark({ field, className, children }: { field: Field; className?: string; children: ReactNode }) {
  return (
    <span data-hf-field={field} className={cn("relative z-0 inline-block", className)}>
      <span data-hf-hl className="absolute -inset-x-1 -inset-y-px -z-10 origin-left rounded-[3px] bg-[rgba(106,47,224,0.16)] ring-1 ring-[rgba(106,47,224,0.28)]" />
      {children}
    </span>
  );
}

function Lines({ widths }: { widths: number[] }) {
  return (
    <span className="mt-1 flex flex-col gap-[3px]">
      {widths.map((w, i) => (
        <span key={i} className="h-[3px] rounded-full bg-[#e6e3ef]" style={{ width: `${w}%` }} />
      ))}
    </span>
  );
}

export function HeroFlow() {
  const frameRef = useRef<HTMLDivElement>(null);
  const svgRef = useRef<SVGSVGElement>(null);

  useLayoutEffect(() => {
    const frame = frameRef.current;
    const svg = svgRef.current;
    if (!frame || !svg) return;
    gsap.registerPlugin(ScrollTrigger);
    const q = gsap.utils.selector(frame);
    const html = document.documentElement;

    /* ---------- wires: measured from the layout ---------- */
    const layout = () => {
      if (getComputedStyle(svg).display === "none") return;
      const box = svg.getBoundingClientRect();
      if (!box.width) return;
      const k = svg.clientWidth / box.width; // undo any scroll scale on the frame
      svg.setAttribute("viewBox", `0 0 ${svg.clientWidth} ${svg.clientHeight}`);
      const pt = (r: DOMRect, fx: number, fy: number) => ({ x: (r.left + r.width * fx - box.left) * k, y: (r.top + r.height * fy - box.top) * k });
      const rect = (sel: string) => frame.querySelector(sel)?.getBoundingClientRect();
      const doc = rect('[data-hf="doc"]');
      const setPath = (id: string, d: string) => {
        frame.querySelectorAll(`[data-wire="${id}"]`).forEach((p) => p.setAttribute("d", d));
        const dot = frame.querySelector(`[data-wire-dot="${id}"]`);
        const m = d.match(/^M ([\d.-]+) ([\d.-]+)/);
        if (dot && m) {
          dot.setAttribute("cx", m[1]!);
          dot.setAttribute("cy", m[2]!);
        }
      };
      FIELDS.forEach((f) => {
        const a = rect(`[data-hf-field="${f}"]`);
        const b = rect(`[data-hf-row="${f}"]`);
        if (!a || !b || !doc) return;
        const p1 = { x: (doc.right - box.left) * k - 2, y: pt(a, 0, 0.5).y };
        const p2 = pt(b, 0, 0.5);
        const dx = (p2.x - p1.x) * 0.5;
        setPath(`f-${f}`, `M ${p1.x.toFixed(1)} ${p1.y.toFixed(1)} C ${(p1.x + dx).toFixed(1)} ${p1.y.toFixed(1)} ${(p2.x - dx).toFixed(1)} ${p2.y.toFixed(1)} ${(p2.x - 3).toFixed(1)} ${p2.y.toFixed(1)}`);
      });
      const sk = rect('[data-hf-row="skills"]');
      const mh = rect('[data-hf="match-head"]');
      const prof = rect('[data-hf="profile"]');
      if (sk && mh && prof) {
        const p1 = { x: (prof.left - box.left) * k, y: pt(sk, 0, 0.5).y };
        const p2 = { x: (prof.left - box.left) * k, y: pt(mh, 0, 0.5).y };
        setPath("skills-match", `M ${p1.x.toFixed(1)} ${p1.y.toFixed(1)} C ${(p1.x - 26).toFixed(1)} ${p1.y.toFixed(1)} ${(p2.x - 26).toFixed(1)} ${p2.y.toFixed(1)} ${p2.x.toFixed(1)} ${p2.y.toFixed(1)}`);
      }
      const match = rect('[data-hf="match"]');
      const dot = rect(`[data-hf-stage="${REACHED - 1}"]`);
      if (match && dot) {
        const p1 = pt(match, 0.5, 1);
        const p2 = pt(dot, 0.5, 0);
        setPath("match-rail", `M ${p1.x.toFixed(1)} ${p1.y.toFixed(1)} C ${p1.x.toFixed(1)} ${(p1.y + 24).toFixed(1)} ${p2.x.toFixed(1)} ${(p2.y - 24).toFixed(1)} ${p2.x.toFixed(1)} ${(p2.y - 4).toFixed(1)}`);
      }
    };
    layout();
    const ro = new ResizeObserver(layout);
    ro.observe(frame);
    document.fonts?.ready.then(layout);

    const mm = gsap.matchMedia();
    mm.add(
      { motion: "(prefers-reduced-motion: no-preference)", reduce: "(prefers-reduced-motion: reduce)" },
      (ctx) => {
        const { motion } = ctx.conditions as { motion: boolean };
        const wires = q("[data-wire]:not([data-pulse])");
        const dots = q("[data-wire-dot]");
        // The CSS start states only exist when the inline motion flag was set.
        if (!motion || !html.classList.contains("hw-anim")) {
          gsap.set(wires, { strokeDashoffset: 0 });
          gsap.set(dots, { autoAlpha: 1 });
          return;
        }

        const docEl = q('[data-hf="doc"]')[0]!;
        const beam = q('[data-hf="beam"]')[0]!;
        const lit = q("[data-hf-lit]");
        const mover = q('[data-hf="mover"]')[0]!;
        const fill = q('[data-hf="fill"]')[0]!;
        const draw = (id: string) => q(`[data-wire="${id}"]:not([data-pulse])`);
        const pulse = (id: string) => q(`[data-wire="${id}"][data-pulse]`);
        const pct = (s: number) => (s / (STAGES.length - 1)) * 100;

        // Start after the CSS page reveal has finished (≈1.5 s after navigation).
        const delay = Math.max(0.15, 1.5 - performance.now() / 1000);
        const tl = gsap.timeline({ delay, defaults: { ease: "power3.out" } });

        // 02 — the scan reads the page; each field lights as the beam passes,
        // then its wire draws across and the value lands in the profile.
        const SCAN_AT = 0;
        const SCAN_DUR = 1.6;
        tl.fromTo(q('[data-hf="profile"]'), { autoAlpha: 0, x: 18 }, { autoAlpha: 1, x: 0, duration: 0.7 }, SCAN_AT)
          .fromTo(beam, { autoAlpha: 0, y: 0 }, { autoAlpha: 1, duration: 0.2 }, SCAN_AT)
          .to(beam, { y: () => docEl.clientHeight - beam.clientHeight, duration: SCAN_DUR, ease: "sine.inOut" }, SCAN_AT)
          .to(beam, { autoAlpha: 0, duration: 0.3 }, SCAN_AT + SCAN_DUR - 0.1);
        FIELDS.forEach((f) => {
          const el = q(`[data-hf-field="${f}"]`)[0];
          const frac = el ? (el.offsetTop + el.offsetHeight / 2) / Math.max(1, docEl.clientHeight) : 0.5;
          const at = SCAN_AT + SCAN_DUR * Math.min(1, Math.max(0, frac));
          tl.fromTo(q(`[data-hf-field="${f}"] [data-hf-hl]`), { scaleX: 0 }, { scaleX: 1, duration: 0.35 }, at)
            .fromTo(q(`[data-wire-dot="f-${f}"]`), { autoAlpha: 0 }, { autoAlpha: 1, duration: 0.2 }, at + 0.1)
            .fromTo(draw(`f-${f}`), { strokeDashoffset: 1 }, { strokeDashoffset: 0, duration: 0.55, ease: "power2.inOut" }, at + 0.12)
            .fromTo(pulse(`f-${f}`), { strokeDashoffset: 0.14, autoAlpha: 1 }, { strokeDashoffset: -1, duration: 0.7, ease: "power1.in" }, at + 0.12)
            .to(pulse(`f-${f}`), { autoAlpha: 0, duration: 0.15 }, at + 0.75)
            .fromTo(q(`[data-hf-row="${f}"] [data-hf-val]`), { clipPath: "inset(0% 100% 0% 0%)" }, { clipPath: "inset(0% 0% 0% 0%)", duration: 0.5 }, at + 0.55);
        });

        // 03 — skills flow into the job's requirements; verdicts appear
        const M = SCAN_AT + SCAN_DUR + 0.55;
        tl.fromTo(draw("skills-match"), { strokeDashoffset: 1 }, { strokeDashoffset: 0, duration: 0.5, ease: "power2.inOut" }, M)
          .fromTo(pulse("skills-match"), { strokeDashoffset: 0.14, autoAlpha: 1 }, { strokeDashoffset: -1, duration: 0.6, ease: "power1.in" }, M)
          .to(pulse("skills-match"), { autoAlpha: 0, duration: 0.15 }, M + 0.55)
          .fromTo(q('[data-hf="match"]'), { autoAlpha: 0, x: 18 }, { autoAlpha: 1, x: 0, duration: 0.6 }, M + 0.15)
          .fromTo(q("[data-hf-req]"), { autoAlpha: 0, x: 10 }, { autoAlpha: 1, x: 0, duration: 0.45, stagger: 0.12 }, M + 0.35)
          .fromTo(q("[data-hf-verdict]"), { autoAlpha: 0, scale: 0.5 }, { autoAlpha: 1, scale: 1, duration: 0.45, stagger: 0.16, ease: "back.out(2)" }, M + 0.6);

        // 04 — into the pipeline, stage by stage
        const P = M + 1.55;
        tl.fromTo(draw("match-rail"), { strokeDashoffset: 1 }, { strokeDashoffset: 0, duration: 0.5, ease: "power2.inOut" }, P)
          .fromTo(q('[data-hf="rail"]'), { autoAlpha: 0, y: 16 }, { autoAlpha: 1, y: 0, duration: 0.6 }, P + 0.1)
          .fromTo(fill, { scaleX: 0 }, { scaleX: 0, duration: 0.01 }, P)
          .fromTo(mover, { x: 0, xPercent: 0 }, { x: 0, xPercent: 0, duration: 0.01 }, P) // x: 0 drops the server-rendered translateX
          .fromTo(lit, { autoAlpha: 0, scale: 0.4 }, { autoAlpha: 0, scale: 0.4, duration: 0.01 }, P)
          .to(lit[0]!, { autoAlpha: 1, scale: 1, duration: 0.35, ease: "back.out(2)" }, P + 0.45);
        for (let s = 1; s <= REACHED; s++) {
          const at = P + 0.45 + s * 0.5;
          tl.to(fill, { scaleX: s / (STAGES.length - 1), duration: 0.45, ease: "power2.inOut" }, at - 0.3)
            .to(mover, { xPercent: pct(s), duration: 0.45, ease: "power2.inOut" }, at - 0.3)
            .to(lit[s]!, { autoAlpha: 1, scale: 1, duration: 0.35, ease: "back.out(2)" }, at);
        }

        // While the hero scrolls away, the whole frame tips back a little.
        const hero = frame.closest("section");
        gsap.to(frame, {
          y: 36,
          rotateX: 7,
          scale: 0.97,
          transformPerspective: 1400,
          transformOrigin: "50% 0%",
          ease: "none",
          scrollTrigger: { trigger: hero, start: "top top", end: "bottom top", scrub: 0.6 },
        });

        return () => {
          tl.kill();
        };
      },
    );

    return () => {
      ro.disconnect();
      mm.revert();
    };
  }, []);

  const fillTo = REACHED / (STAGES.length - 1);

  return (
    <figure
      aria-label="How HireWise works, illustrated with sample data: a CV is read and turned into a structured profile, the profile is matched to a job's requirements, and the candidate moves through the hiring pipeline."
      className="relative"
    >
      <div
        ref={frameRef}
        className="hw-flow relative overflow-hidden rounded-[2rem] border border-line bg-surface/75 p-3 shadow-[var(--shadow-lg)] backdrop-blur-sm sm:p-5"
        aria-hidden
      >
        {/* wires */}
        <svg ref={svgRef} className="pointer-events-none absolute inset-0 z-20 hidden size-full overflow-visible sm:block" fill="none">
          <defs>
            <linearGradient id="hf-wire" x1="0" y1="0" x2="1" y2="0">
              <stop offset="0" stopColor="var(--brand)" />
              <stop offset="1" stopColor="var(--ai)" />
            </linearGradient>
            <filter id="hf-glow" x="-20%" y="-50%" width="140%" height="200%">
              <feGaussianBlur stdDeviation="2.2" />
            </filter>
          </defs>
          {WIRES.map((id) => (
            <g key={id}>
              <path data-wire={id} pathLength={1} strokeDasharray="1" strokeDashoffset={1} stroke="url(#hf-wire)" strokeOpacity={0.55} strokeWidth={1.3} strokeLinecap="round" />
              <path data-wire={id} data-pulse pathLength={1} strokeDasharray="0.14 1.2" strokeDashoffset={0.14} stroke="var(--pink)" strokeWidth={3} strokeLinecap="round" filter="url(#hf-glow)" opacity={0} />
              {id.startsWith("f-") && <circle data-wire-dot={id} r={2.6} fill="var(--brand)" opacity={0} />}
            </g>
          ))}
        </svg>

        <div className="relative grid gap-3 sm:grid-cols-[minmax(0,1.05fr)_minmax(0,1fr)] sm:gap-x-12 sm:gap-y-4">
          {/* 01 — the CV */}
          <div className="relative sm:row-span-2 [perspective:1100px]">
            <p data-hf="file" className="mb-2 flex items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-line bg-surface px-2.5 py-1 text-[0.625rem] font-semibold text-fg-muted shadow-xs">
                <FileText className="size-3 text-pink-ink" /> amina-rahman-cv.pdf
              </span>
              <span className="font-mono text-[0.5625rem] font-semibold tracking-[0.16em] text-fg-subtle uppercase">
                <span className="text-brand-ink">01</span> CV in
              </span>
            </p>
            <div
              data-hf="doc"
             
              className="relative origin-left overflow-hidden rounded-[14px] bg-[#fdfcff] p-4 text-[#1a1726] shadow-[0_1px_0_rgba(255,255,255,0.9)_inset,0_24px_50px_-24px_rgba(60,30,140,0.45),0_2px_6px_rgba(20,14,40,0.08)] ring-1 ring-black/[0.06] [transform:rotateY(8deg)]"
            >
              {/* folded corner */}
              <span className="absolute top-0 right-0 size-6 bg-[linear-gradient(225deg,var(--surface)_50%,#e9e5f5_50%)]" />
              <div className="flex items-center gap-2.5">
                <span className="inline-flex size-8 shrink-0 items-center justify-center rounded-full bg-[linear-gradient(140deg,#6a2fe0,#2a66f0)] text-[0.625rem] font-bold text-white">AR</span>
                <span className="min-w-0">
                  <Mark field="name" className="text-[0.875rem] leading-tight font-bold tracking-[-0.01em]">
                    Amina Rahman
                  </Mark>
                  <span className="block text-[0.5rem] font-semibold tracking-[0.14em] text-[#6b6680] uppercase">Frontend engineer</span>
                </span>
              </div>
              <p className="mt-2 text-[0.5625rem] text-[#4b4660]">
                <Mark field="contact">amina@example.com · Lahore</Mark>
              </p>
              <span className="mt-2.5 block h-px bg-[#ebe8f3]" />
              <Section title="Experience">
                <Mark field="exp" className="text-[0.5625rem] font-semibold">
                  Senior frontend engineer · 2021–now
                </Mark>
                <Lines widths={[92, 84, 60]} />
                <span className="mt-1.5 block text-[0.5625rem] font-semibold">Frontend developer · 2019–2021</span>
                <Lines widths={[88, 54]} />
              </Section>
              <Section title="Education">
                <Mark field="edu" className="text-[0.5625rem] font-semibold">
                  BS Computer Science · 2019
                </Mark>
              </Section>
              <Section title="Skills">
                <Mark field="skills" className="text-[0.5625rem] font-semibold">
                  React · TypeScript · Next.js · Testing · GraphQL
                </Mark>
              </Section>
              <Section title="Projects">
                <Lines widths={[80, 66]} />
              </Section>
              {/* scan beam */}
              <span data-hf="beam" className="pointer-events-none absolute inset-x-0 top-0 h-10 border-b-2 border-[#2a66f0] bg-[linear-gradient(180deg,transparent,rgba(42,102,240,0.14))] opacity-0" />
            </div>
          </div>

          {/* 02 — parsed profile */}
          <div data-hf="profile" className="relative z-10 rounded-2xl border border-line bg-surface p-3.5 shadow-[var(--shadow-md)]">
            <Caption n="02">Parsed profile</Caption>
            <dl className="mt-2.5 flex flex-col gap-1.5 text-[0.6875rem]">
              {PROFILE.map((r) => (
                <div key={r.key} data-hf-row={r.key} className="grid grid-cols-[4.75rem_minmax(0,1fr)] items-center gap-2 rounded-lg bg-subtle/60 px-2 py-1">
                  <dt className="font-mono text-[0.625rem] text-fg-subtle">{r.label}</dt>
                  <dd data-hf-val className="min-w-0 truncate font-semibold text-fg">
                    {r.value}
                  </dd>
                </div>
              ))}
            </dl>
          </div>

          {/* 03 — matched to the job */}
          <div data-hf="match" className="relative z-10 rounded-2xl border border-line bg-surface p-3.5 shadow-[var(--shadow-md)]">
            <div data-hf="match-head" className="flex items-center justify-between gap-2">
              <Caption n="03">Job match</Caption>
              <span className="truncate rounded-full bg-ai-soft px-2 py-0.5 text-[0.625rem] font-semibold text-ai-ink">Frontend engineer</span>
            </div>
            <ul className="mt-2.5 flex flex-col gap-1.5">
              {REQS.map((r) => (
                <li key={r.name} data-hf-req className="flex items-center justify-between gap-2 text-[0.6875rem]">
                  <span className="min-w-0 truncate font-semibold text-fg">
                    {r.name} <span className="font-normal text-fg-subtle">· {r.need}</span>
                  </span>
                  <span
                    data-hf-verdict
                    className={cn(
                      "inline-flex shrink-0 items-center gap-1 rounded-full px-1.5 py-px text-[0.5625rem] font-bold uppercase",
                      r.verdict === "present" ? "bg-success-soft text-success-ink" : "bg-warning-soft text-warning-ink",
                    )}
                  >
                    {r.verdict === "present" && <Check className="size-2.5" strokeWidth={3.5} />}
                    {r.verdict}
                  </span>
                </li>
              ))}
            </ul>
          </div>

          {/* 04 — the pipeline */}
          <div data-hf="rail" className="relative z-10 rounded-2xl border border-line bg-surface p-3.5 shadow-[var(--shadow-md)] sm:col-span-2">
            <div className="flex items-center justify-between gap-3">
              <Caption n="04">Pipeline</Caption>
              <span className="text-[0.5625rem] font-medium text-fg-subtle">Illustration · sample data</span>
            </div>
            <div className="relative mx-5 mt-4 mb-1 h-10 sm:mx-7">
              <div className="absolute inset-x-0 top-[5px] h-[3px] rounded-full bg-line">
                <span data-hf="fill" className="absolute inset-0 origin-left rounded-full bg-[linear-gradient(90deg,var(--brand),var(--ai),var(--pink))]" style={{ transform: `scaleX(${fillTo})` }} />
              </div>
              {STAGES.map((s, i) => (
                <div key={s} className="absolute top-0 flex -translate-x-1/2 flex-col items-center" style={{ left: `${(i / (STAGES.length - 1)) * 100}%` }}>
                  <span data-hf-stage={i} className="relative inline-flex size-[13px] items-center justify-center rounded-full border-2 border-line-strong bg-surface">
                    {i <= REACHED && <span data-hf-lit className="absolute -inset-[2px] rounded-full bg-[linear-gradient(140deg,var(--brand),var(--ai))] shadow-[var(--glow-brand)]" />}
                  </span>
                  <span className={cn("mt-1.5 text-[0.5625rem] font-semibold whitespace-nowrap", i <= REACHED ? "text-fg" : "text-fg-subtle")}>{s}</span>
                </div>
              ))}
              {/* the mover spans the track, so xPercent = progress along it */}
              <div data-hf="mover" className="pointer-events-none absolute inset-x-0 -top-[22px]" style={{ transform: `translateX(${fillTo * 100}%)` }}>
                <span className="absolute left-0 inline-flex -translate-x-1/2 items-center rounded-full bg-fg px-1.5 py-0.5 text-[0.5625rem] font-bold text-canvas shadow-[var(--shadow-md)]">
                  Amina
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </figure>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="mt-2.5">
      <p className="text-[0.4375rem] font-bold tracking-[0.2em] text-[#6a2fe0] uppercase">{title}</p>
      <div className="mt-0.5 flex flex-col">{children}</div>
    </div>
  );
}
