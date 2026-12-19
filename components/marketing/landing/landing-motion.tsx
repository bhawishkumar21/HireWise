"use client";

import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { useLayoutEffect } from "react";

/*
 * Scroll-driven landing motion, in one place (gsap-web + accessible-animation).
 * The hero, kinetic type, role panels and CTA title manage their own motion.
 *
 *   Journey  — the line fills with scroll (scaleX on desktop, scaleY below);
 *              steps light up as the line reaches them.
 *   Reveals  — [data-reveal] blocks rise in, batched (one trigger per batch).
 *   Screening — the resume is scanned, steps tick, bars and the ring fill.
 *   Board    — the talent-board columns drift at slightly different speeds.
 *   Hero     — the neon aura sinks slightly as the hero scrolls away.
 * Section titles (BlurTitle), the five-step audience story, the hero
 * recruitment flow, the integration arc, the feedback deck and the closing
 * wordmark own their motion.
 *
 * transform/opacity/stroke-dashoffset only (60fps-animation). No pinning and
 * no scroll hijacking. Reduced motion: everything is shown in its final state.
 */
export function LandingMotion() {
  useLayoutEffect(() => {
    gsap.registerPlugin(ScrollTrigger);
    const all = (name: string) => gsap.utils.toArray<HTMLElement>(`[data-hw="${name}"]`);
    const one = (name: string) => document.querySelector<HTMLElement>(`[data-hw="${name}"]`);

    const mm = gsap.matchMedia();
    mm.add(
      {
        motion: "(prefers-reduced-motion: no-preference)",
        reduce: "(prefers-reduced-motion: reduce)",
        desktop: "(min-width: 1024px)",
      },
      (ctx) => {
        const { motion, desktop } = ctx.conditions as { motion: boolean; desktop: boolean };
        const steps = all(desktop ? "journey-step" : "journey-step-m");
        const line = one(desktop ? "journey-line-x" : "journey-line-y");

        if (!motion) {
          steps.forEach((s) => s.classList.add("is-active"));
          gsap.set(line, desktop ? { scaleX: 1 } : { scaleY: 1 });
          return;
        }

        /* ---------- Journey ---------- */
        const n = steps.length;
        gsap.fromTo(line, desktop ? { scaleX: 0 } : { scaleY: 0 }, {
          ...(desktop ? { scaleX: 1 } : { scaleY: 1 }),
          ease: "none",
          scrollTrigger: {
            trigger: one("journey"),
            start: desktop ? "top 70%" : "top 75%",
            end: desktop ? "bottom 45%" : "bottom 60%",
            scrub: 0.6,
            onUpdate: (self) => {
              const reached = Math.floor(self.progress * (n - 1) + 0.35);
              steps.forEach((s, i) => s.classList.toggle("is-active", i <= reached && self.progress > 0.02));
            },
          },
        });

        /* ---------- Section reveals ---------- */
        const reveals = all("reveal");
        gsap.set(reveals, { y: 36, autoAlpha: 0 });
        ScrollTrigger.batch(reveals, {
          start: "top 86%",
          once: true,
          onEnter: (batch) => gsap.to(batch, { y: 0, autoAlpha: 1, duration: 0.9, ease: "power3.out", stagger: 0.1, overwrite: true }),
        });

        /* ---------- AI screening demo ---------- */
        const ring = one("score-ring");
        const ringTo = Number(ring?.getAttribute("stroke-dashoffset") ?? 0);
        const scan = gsap.timeline({ scrollTrigger: { trigger: one("scan"), start: "top 75%", once: true } });
        scan
          .fromTo(one("scan-beam"), { autoAlpha: 0, yPercent: -100 }, { autoAlpha: 1, yPercent: 900, duration: 1.2, ease: "power1.inOut" })
          .to(one("scan-beam"), { autoAlpha: 0, duration: 0.2 })
          .fromTo(all("scan-step"), { x: -10, autoAlpha: 0 }, { x: 0, autoAlpha: 1, duration: 0.45, stagger: 0.18, ease: "power2.out" }, 0.3)
          .fromTo(all("crit-bar"), { scaleX: 0 }, { scaleX: 1, duration: 0.9, stagger: 0.08, ease: "power3.out" }, 0.6)
          .fromTo(ring, { strokeDashoffset: 100 }, { strokeDashoffset: ringTo, duration: 1.1, ease: "power2.out" }, 0.6);

        /* ---------- Hero aura (Tier 1) ---------- */
        const hero = one("hero");
        gsap.to(one("aura"), { yPercent: 18, ease: "none", scrollTrigger: { trigger: hero, start: "top top", end: "bottom top", scrub: true } });

        /* ---------- Talent board drift (Tier 1: motion users only) ---------- */
        all("board-col").forEach((col) => {
          const speed = Number(col.dataset.speed ?? 0);
          gsap.fromTo(
            col,
            { yPercent: speed },
            { yPercent: -speed, ease: "none", scrollTrigger: { trigger: col.parentElement, start: "top bottom", end: "bottom top", scrub: 1 } },
          );
        });
      },
    );

    // Fonts can change line breaks and section heights after first layout.
    document.fonts?.ready.then(() => ScrollTrigger.refresh());

    return () => mm.revert();
  }, []);

  return null;
}
