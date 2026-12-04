"use client";

import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { useLayoutEffect } from "react";

/*
 * All landing-page motion, in one place (gsap-web + accessible-animation skills).
 *
 *   Hero  — headline words, copy, CTAs and frame enter with CSS on first paint;
 *           then GSAP plays one orchestrated story inside the board:
 *           the board settles, the AI score fills, Sara's card moves from
 *           Screening to Shortlisted, then the "email queued" notice appears.
 *   Scroll — feature tiles reveal in batches, the workflow line fills as you
 *           read, AI connectors draw in, the hero background drifts slightly.
 *
 * Only transform/opacity/stroke-dashoffset are animated (60fps-animation skill).
 * Reduced motion: nothing moves; steps still highlight (colour only) and every
 * element is visible immediately. No smooth-scroll hijacking, no pinning.
 * Framer Motion is not used, so GSAP is the only thing writing transforms.
 */
export function LandingMotion() {
  useLayoutEffect(() => {
    gsap.registerPlugin(ScrollTrigger);
    const html = document.documentElement;
    const all = (name: string) => gsap.utils.toArray<HTMLElement>(`[data-hw="${name}"]`);
    const one = (name: string) => document.querySelector<HTMLElement>(`[data-hw="${name}"]`);

    const mm = gsap.matchMedia();
    mm.add({ motion: "(prefers-reduced-motion: no-preference)", reduce: "(prefers-reduced-motion: reduce)" }, (ctx) => {
      const { motion } = ctx.conditions as { motion: boolean; reduce: boolean };
      const steps = all("step");

      if (!motion) {
        html.classList.add("hw-ready");
        gsap.set(all("connector"), { strokeDashoffset: 0 });
        gsap.set(one("steps-progress"), { scaleY: 1 });
        steps.forEach((step) => ScrollTrigger.create({ trigger: step, start: "top 65%", toggleClass: "is-active" }));
        return;
      }

      /* ---------------- Hero board story ----------------
         The headline, copy and frame animate with CSS on first paint. GSAP
         only tells the story inside the board — and skips it when the page
         was slow to become interactive, so nothing already visible is hidden
         again (the CSS failsafe has revealed the finished board by then). */
      // Clock = the frame's own CSS entrance (restarts on client-side navigation too).
      const frameAnim = document.querySelector<HTMLElement>(".hw-frame.hw-fade-up")?.getAnimations()[0];
      const elapsed = frameAnim ? Number(frameAnim.currentTime ?? 0) / 1000 : 0;
      const late = elapsed > 2;
      const mover = one("mover");
      const ring = one("ring");
      const score = one("score");
      const scoreTo = Number(score?.dataset.value ?? 0);
      const counter = { v: 0 };

      // Where Sara's card starts: just under the last card in Screening.
      const list = one("screening-list");
      const lastInList = list?.lastElementChild as HTMLElement | null;
      let from = { x: 0, y: 0 };
      if (mover && lastInList && lastInList.offsetParent !== null) {
        const a = lastInList.getBoundingClientRect();
        const b = mover.getBoundingClientRect();
        from = { x: a.left - b.left, y: a.bottom + 8 - b.top };
      }

      // Start as the CSS frame entrance settles (it has a 0.56s delay and lasts 0.8s).
      const tl = gsap.timeline({ defaults: { ease: "power3.out" }, delay: Math.max(0, 0.85 - elapsed), paused: late });
      tl.fromTo(all("col"), { y: 14, autoAlpha: 0 }, { y: 0, autoAlpha: 1, duration: 0.6, stagger: 0.06 })
        .fromTo(all("card"), { y: 10, autoAlpha: 0 }, { y: 0, autoAlpha: 1, duration: 0.5, stagger: 0.04 }, "-=0.45")
        .fromTo(mover, { x: from.x, y: from.y, autoAlpha: 0 }, { x: from.x, y: from.y, autoAlpha: 1, duration: 0.4 }, "<0.15")
        .fromTo(all("ai-panel"), { y: 24, autoAlpha: 0 }, { y: 0, autoAlpha: 1, duration: 0.6 }, "-=0.25")
        .fromTo(ring, { strokeDashoffset: 100 }, { strokeDashoffset: 100 - scoreTo, duration: 0.9, ease: "power2.out" }, "<0.1")
        .fromTo(
          counter,
          { v: 0 },
          {
            v: scoreTo,
            duration: 0.9,
            ease: "power2.out",
            onUpdate: () => {
              if (score) score.textContent = String(Math.round(counter.v));
            },
          },
          "<",
        )
        // Shortlist: lift, travel, settle.
        .to(mover, { rotate: -2, scale: 1.03, duration: 0.22, ease: "power2.out" }, "+=0.1")
        .to(mover, { x: 0, y: 0, duration: 0.8, ease: "power3.inOut" })
        .to(mover, { rotate: 0, scale: 1, duration: 0.35, ease: "back.out(2)" }, "-=0.2")
        .fromTo(all("toast"), { y: -10, autoAlpha: 0 }, { y: 0, autoAlpha: 1, duration: 0.5, ease: "back.out(1.6)" }, "-=0.1");

      // Initial states are set (immediateRender); hand control from CSS to GSAP.
      // When late, jump to the end state instead of replaying the story.
      if (late) tl.progress(1);
      html.classList.add("hw-ready");

      /* ---------------- Scroll ---------------- */

      // Hero background drifts a little slower than the page (Tier 1: motion only).
      gsap.to(one("hero-bg"), {
        yPercent: 12,
        ease: "none",
        scrollTrigger: { trigger: one("hero-bg")?.parentElement, start: "top top", end: "bottom top", scrub: true },
      });

      // Feature tiles: one batched reveal, not a trigger per element.
      const tiles = all("tile");
      gsap.set(tiles, { y: 32, autoAlpha: 0 });
      ScrollTrigger.batch(tiles, {
        start: "top 88%",
        once: true,
        onEnter: (batch) => gsap.to(batch, { y: 0, autoAlpha: 1, duration: 0.75, ease: "power3.out", stagger: 0.08, overwrite: true }),
      });

      // Workflow: the line fills with reading progress; each step lights up when reached.
      gsap.fromTo(
        one("steps-progress"),
        { scaleY: 0 },
        { scaleY: 1, ease: "none", scrollTrigger: { trigger: one("steps"), start: "top 65%", end: "bottom 65%", scrub: 0.6 } },
      );
      steps.forEach((step) => ScrollTrigger.create({ trigger: step, start: "top 65%", toggleClass: "is-active" }));

      // AI diagram: connectors draw from resume to profile.
      const connectors = all("connector");
      gsap.set(connectors, { strokeDashoffset: 1 });
      gsap.to(connectors, {
        strokeDashoffset: 0,
        duration: 0.9,
        ease: "power2.inOut",
        stagger: 0.12,
        scrollTrigger: { trigger: one("ai-visual"), start: "top 75%", once: true },
      });

      // Dashboard preview: a single gentle rise.
      gsap.fromTo(
        one("preview"),
        { y: 48, autoAlpha: 0 },
        { y: 0, autoAlpha: 1, duration: 1, ease: "expo.out", scrollTrigger: { trigger: one("preview"), start: "top 85%", once: true } },
      );
    });

    // Fonts can change line breaks and section heights after first layout.
    document.fonts?.ready.then(() => ScrollTrigger.refresh());

    return () => {
      mm.revert();
      html.classList.remove("hw-ready");
    };
  }, []);

  return null;
}
