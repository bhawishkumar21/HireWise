"use client";

import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { useLayoutEffect, useRef } from "react";

/*
 * Closing wordmark: "HireWise" set edge to edge in the neon gradient. As the
 * page ends, the letters rise into place and come into focus from a blur
 * (scrubbed to scroll, so it never plays unseen).
 * Each letter clips its own slice of one 8-letter-wide gradient, so the
 * gradient reads continuously and survives per-letter transforms.
 * Decorative (aria-hidden) — the brand name is already in the header/footer.
 * Reduced motion: shown sharp and still.
 */
export function WordmarkFinale() {
  const ref = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    gsap.registerPlugin(ScrollTrigger);
    const mm = gsap.matchMedia();
    mm.add("(prefers-reduced-motion: no-preference)", () => {
      const letters = el.querySelectorAll<HTMLElement>("[data-wl]");
      gsap.fromTo(
        letters,
        { yPercent: 40, filter: "blur(18px)", opacity: 0.25 },
        {
          yPercent: 0,
          filter: "blur(0px)",
          opacity: 1,
          ease: "power2.out",
          stagger: 0.04,
          scrollTrigger: { trigger: el, start: "top 98%", end: "bottom 92%", scrub: 0.8 },
        },
      );
    });
    return () => mm.revert();
  }, []);

  return (
    <div ref={ref} aria-hidden className="pointer-events-none mx-auto max-w-[100rem] overflow-hidden px-2 select-none">
      <p className="hw-wordmark flex justify-center">
        {[..."HireWise"].map((ch, i) => (
          <span key={i} data-wl className="hw-wordmark-l inline-block" style={{ backgroundPosition: `${(i / 7) * 100}% 0` }}>
            {ch}
          </span>
        ))}
      </p>
    </div>
  );
}
