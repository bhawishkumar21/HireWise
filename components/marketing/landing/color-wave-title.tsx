"use client";

import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { SplitText } from "gsap/SplitText";
import { useLayoutEffect, useRef } from "react";

/*
 * Coloured typography: when the title scrolls into view its letters rise in
 * with a short stagger while a wave of colour travels across them through the
 * four brand tones (purple → blue → pink → violet, read from the CSS tokens so
 * both themes work) and settles back on the heading's own colour. Hovering
 * the title replays the wave. Nothing flashes or loops.
 *
 * gsap-web: SplitText with aria:"auto" (the heading keeps its accessible
 * text), autoSplit re-splits after font load/resize, split.revert() on cleanup.
 * Reduced motion: the final colours are applied with no movement.
 */
export function ColorWaveTitle({ text, className, id }: { text: string; className?: string; id?: string }) {
  const ref = useRef<HTMLHeadingElement>(null);

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    gsap.registerPlugin(ScrollTrigger, SplitText);
    const tones = () => {
      const cs = getComputedStyle(el);
      return [1, 2, 3, 4].map((n) => cs.getPropertyValue(`--tone-${n}`).trim());
    };

    const mm = gsap.matchMedia();
    mm.add({ motion: "(prefers-reduced-motion: no-preference)", reduce: "(prefers-reduced-motion: reduce)" }, (ctx) => {
      const { motion } = ctx.conditions as { motion: boolean };
      let wave: gsap.core.Timeline | null = null;
      let trigger: ScrollTrigger | null = null;
      let entered = false;
      const split = SplitText.create(el, {
        type: "words,chars",
        aria: "auto",
        autoSplit: true,
        onSplit: (self) => {
          const chars = self.chars as HTMLElement[];
          if (!motion) return; // reduced motion: the heading keeps its own colour
          const play = () => {
            wave?.kill();
            const wav = tones();
            const own = getComputedStyle(el).color;
            wave = gsap.timeline({ onComplete: () => gsap.set(chars, { clearProps: "color" }) });
            chars.forEach((c, i) => {
              wave!.to(c, { keyframes: [...wav.map((color) => ({ color, duration: 0.2 })), { color: own, duration: 0.5 }], ease: "sine.inOut" }, i * 0.03);
            });
          };
          el.onmouseenter = () => entered && play();
          if (entered) return; // re-split after resize/font load: keep the settled state
          gsap.set(chars, { yPercent: 70, autoAlpha: 0 });
          trigger?.kill();
          trigger = ScrollTrigger.create({
            trigger: el,
            start: "top 82%",
            once: true,
            onEnter: () => {
              entered = true;
              gsap.to(chars, { yPercent: 0, autoAlpha: 1, duration: 0.8, ease: "power3.out", stagger: 0.022 });
              play();
            },
          });
        },
      });
      return () => {
        el.onmouseenter = null;
        trigger?.kill();
        wave?.kill();
        gsap.set(el.querySelectorAll("*"), { clearProps: "color" });
        split.revert();
      };
    });
    return () => mm.revert();
  }, [text]);

  return (
    <h2 ref={ref} id={id} className={className}>
      {text}
    </h2>
  );
}
