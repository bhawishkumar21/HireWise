"use client";

import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { ChevronLeft, ChevronRight, Star } from "lucide-react";
import { useLayoutEffect, useRef, useState } from "react";

/*
 * "Feedback, side by side" — interviewer feedback cards rise out of an
 * envelope and fan out, then can be flipped through. Inspired by an animated
 * testimonial reveal, but the cards are HireWise's own product: structured
 * interviewer feedback (5-point ratings + a recommendation, using the real
 * labels). People and words are clearly-marked samples — no invented reviews.
 *
 * Motion (gsap-web + 60fps-animation):
 *  - Scroll (scrubbed): cards rise from the envelope, the envelope sinks away,
 *    the deck fans open. `fan` and `rise` are two numbers; every card is
 *    placed from them plus the deck position `cur` (transform/opacity only).
 *  - Previous / next turn the deck (a 0.7 s tween of `cur`). Four cards, three
 *    visible, so the card that wraps around does it while invisible.
 *  - Reduced motion: shown open and still; buttons change cards instantly.
 */

const CARDS = [
  { who: "Hassan Naqvi", init: "HN", round: "Technical round", stars: 5, rec: "Strong Hire", tone: "var(--success)", note: "Clear reasoning about state and caching, and asked sharp questions about testing." },
  { who: "Laila Mirza", init: "LM", round: "Panel interview", stars: 4, rec: "Hire", tone: "var(--brand)", note: "Explains trade-offs well. Would benefit from pairing on system design early on." },
  { who: "Omar Farooq", init: "OF", round: "HR round", stars: 4, rec: "Hire", tone: "var(--brand)", note: "Four-week notice period; expectations are within the band for the role." },
  { who: "Zara Ali", init: "ZA", round: "Technical round", stars: 3, rec: "Maybe", tone: "var(--fg-muted)", note: "Solid fundamentals, less depth on accessibility than this role needs." },
];
const N = CARDS.length;
const AVATAR = ["var(--brand)", "var(--pink)", "var(--ai)", "var(--tone-4)"];

function wrap(v: number) {
  return ((((v + N / 2) % N) + N) % N) - N / 2;
}

export function FeedbackDeck() {
  const stageRef = useRef<HTMLDivElement>(null);
  const cardsRef = useRef<(HTMLLIElement | null)[]>([]);
  const envRef = useRef<HTMLDivElement>(null);
  const api = useRef<{ step: (d: number) => void } | null>(null);
  const [index, setIndex] = useState(0);

  useLayoutEffect(() => {
    const stage = stageRef.current;
    if (!stage) return;
    gsap.registerPlugin(ScrollTrigger);
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const s = { fan: reduce ? 1 : 0, rise: reduce ? 1 : 0, cur: 0 };
    let shown = 0;

    const render = () => {
      const w = stage.clientWidth;
      const spread = Math.min(w * 0.36, 300);
      cardsRef.current.forEach((el, i) => {
        if (!el) return;
        const off = wrap(i - s.cur);
        const a = Math.abs(off);
        const x = off * spread * s.fan;
        const y = (1 - s.rise) * 220 + a * 26 * s.fan;
        const r = off * 8 * s.fan;
        const sc = 1 - Math.min(a, 1.5) * 0.1 * s.fan;
        const op = a > 1.35 ? Math.max(0, 1 - (a - 1.35) * 4) : 1 - a * 0.35 * s.fan;
        el.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0) rotate(${r.toFixed(2)}deg) scale(${sc.toFixed(3)})`;
        el.style.opacity = String(op);
        el.style.zIndex = String(10 - Math.round(a * 2));
        el.inert = Math.round(a * 10) !== 0;
      });
      if (envRef.current) {
        envRef.current.style.transform = `translate3d(0, ${(s.rise * 140).toFixed(1)}px, 0)`;
        envRef.current.style.opacity = String(Math.max(0, 1 - s.rise * 1.3));
      }
      const idx = ((Math.round(s.cur) % N) + N) % N;
      if (idx !== shown) {
        shown = idx;
        setIndex(idx);
      }
    };

    api.current = {
      step: (d) => {
        const target = Math.round(s.cur) + d;
        gsap.to(s, { cur: target, duration: reduce ? 0 : 0.7, ease: "power3.out", overwrite: "auto", onUpdate: render, onComplete: render });
      },
    };

    const ro = new ResizeObserver(render);
    ro.observe(stage);
    render();

    let tl: gsap.core.Timeline | null = null;
    if (!reduce) {
      tl = gsap.timeline({
        scrollTrigger: { trigger: stage, start: "top 80%", end: "center 45%", scrub: 0.8 },
        onUpdate: render,
      });
      tl.to(s, { rise: 1, duration: 1, ease: "power2.out" }).to(s, { fan: 1, duration: 0.8, ease: "power2.inOut" }, 0.55);
    }

    return () => {
      ro.disconnect();
      tl?.scrollTrigger?.kill();
      tl?.kill();
      gsap.killTweensOf(s);
      api.current = null;
    };
  }, []);

  const card = CARDS[index]!;

  return (
    <div className="flex flex-col items-center">
      <div ref={stageRef} className="relative h-[24rem] w-full overflow-hidden sm:h-[25rem]">
        {/* Envelope back */}
        <div ref={envRef} className="pointer-events-none absolute bottom-0 left-1/2 z-20 h-[11rem] w-[min(30rem,92%)] -translate-x-1/2" aria-hidden>
          <div className="absolute inset-x-0 bottom-0 h-full rounded-b-[1.5rem] [clip-path:polygon(0_0,50%_58%,100%_0,100%_100%,0_100%)] bg-[linear-gradient(160deg,#8b5cf6,var(--brand)_55%,var(--pink))]" />
          <div className="absolute inset-x-0 bottom-0 h-[70%] rounded-b-[1.5rem] [clip-path:polygon(0_0,50%_62%,100%_0,100%_100%,0_100%)] bg-[linear-gradient(200deg,#a78bfa,#7c3aed_70%)] opacity-90" />
        </div>

        <ul className="absolute inset-x-0 top-6 flex justify-center" aria-label="Sample interviewer feedback">
          {CARDS.map((c, i) => (
            <li
              key={c.who}
              ref={(el) => {
                cardsRef.current[i] = el;
              }}
              aria-hidden={i !== index}
              className="absolute w-[min(19rem,78vw)] rounded-[1.5rem] border border-line bg-surface p-5 text-center shadow-[var(--shadow-lg)] will-change-transform"
            >
              <span className="mx-auto inline-flex size-12 items-center justify-center rounded-2xl font-display text-base font-bold text-white" style={{ background: AVATAR[i] }}>
                {c.init}
              </span>
              <p className="mt-3 font-semibold text-fg">{c.who}</p>
              <p className="text-xs text-fg-subtle">Interviewer · {c.round}</p>
              <p className="mt-3 flex items-center justify-center gap-0.5" aria-label={`Overall rating ${c.stars} out of 5`}>
                {[1, 2, 3, 4, 5].map((n) => (
                  <Star key={n} className="size-4" strokeWidth={0} fill={n <= c.stars ? "var(--warning)" : "var(--line-strong)"} aria-hidden />
                ))}
              </p>
              <p className="mt-3 text-sm leading-relaxed text-fg-muted">&ldquo;{c.note}&rdquo;</p>
              <span className="mt-4 inline-flex rounded-full px-2.5 py-1 text-xs font-semibold" style={{ color: c.tone, background: `color-mix(in srgb, ${c.tone} 12%, transparent)` }}>
                {c.rec}
              </span>
            </li>
          ))}
        </ul>
      </div>
      <div className="mt-2 flex items-center gap-3">
        <button type="button" onClick={() => api.current?.step(-1)} className="inline-flex size-10 cursor-pointer items-center justify-center rounded-full border border-line bg-surface text-fg shadow-xs transition-colors hover:bg-subtle" aria-label="Previous feedback">
          <ChevronLeft className="size-4" aria-hidden />
        </button>
        <p className="min-w-[6.5rem] text-center text-xs font-medium text-fg-subtle tabular-nums" aria-live="polite">
          <span className="sr-only">Showing feedback from {card.who}, </span>
          {index + 1} of {N}
        </p>
        <button type="button" onClick={() => api.current?.step(1)} className="inline-flex size-10 cursor-pointer items-center justify-center rounded-full border border-line bg-surface text-fg shadow-xs transition-colors hover:bg-subtle" aria-label="Next feedback">
          <ChevronRight className="size-4" aria-hidden />
        </button>
      </div>
    </div>
  );
}
