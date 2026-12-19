"use client";

import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { useLayoutEffect, useRef, type ElementType } from "react";
import { neonAt } from "@/lib/neon";

/*
 * Kinetic section title: letters come into focus from a soft blur, left to
 * right, as the title scrolls into view. One phrase can carry the neon
 * gradient (purple → blue → pink) — `accent` is that phrase, matched exactly.
 * The gradient is stepped per letter (each letter gets its own colour from the
 * ramp), so it survives the per-letter transforms (background-clip:text
 * would drop out while letters are on their own compositor layers).
 *
 *  - The split is rendered on the server (no SplitText, no layout shift):
 *    words are nowrap groups, so line breaks never change mid-animation.
 *  - Screen readers get the plain sentence once; the split is aria-hidden.
 *  - Runs once. Reduced motion: no animation at all, the title is just there.
 *  - The blur is short-lived and limited to one headline at a time.
 */
export function BlurTitle({
  text,
  accent,
  id,
  as: Tag = "h2",
  className = "",
}: {
  text: string;
  accent?: string;
  id?: string;
  as?: ElementType;
  className?: string;
}) {
  const ref = useRef<HTMLElement>(null);

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    gsap.registerPlugin(ScrollTrigger);
    const mm = gsap.matchMedia();
    mm.add("(prefers-reduced-motion: no-preference)", () => {
      const chars = el.querySelectorAll<HTMLElement>("[data-bc]");
      gsap.set(chars, { autoAlpha: 0, filter: "blur(12px)", yPercent: 18 });
      gsap.to(chars, {
        autoAlpha: 1,
        filter: "blur(0px)",
        yPercent: 0,
        duration: 0.9,
        ease: "power3.out",
        stagger: { each: 0.028 },
        clearProps: "filter,transform",
        scrollTrigger: { trigger: el, start: "top 85%", once: true },
      });
    });
    return () => mm.revert();
  }, []);

  const words = splitWords(text, accent);

  return (
    <Tag ref={ref} id={id} className={className}>
      <span className="sr-only">{text}</span>
      <span aria-hidden>
        {words.map((word, wi) => (
          <span key={wi}>
            <span className="inline-block whitespace-nowrap">
              {word.map((c, ci) => (
                <span key={ci} data-bc className="inline-block" style={c.color ? { color: c.color } : undefined}>
                  {c.ch}
                </span>
              ))}
            </span>
            {wi < words.length - 1 ? " " : null}
          </span>
        ))}
      </span>
    </Tag>
  );
}

/** Words → letters, with a ramp colour on the letters of the accent phrase. */
function splitWords(text: string, accent?: string) {
  const start = accent ? text.indexOf(accent) : -1;
  const end = start + (accent?.length ?? 0);
  const total = accent ? accent.replace(/ /g, "").length : 0;
  let pos = 0;
  let k = 0;
  return text.split(" ").map((word) => {
    const letters = [...word].map((ch, i) => {
      const at = pos + i;
      const color = start >= 0 && at >= start && at < end ? neonAt(k++ / Math.max(1, total - 1)) : undefined;
      return { ch, color };
    });
    pos += word.length + 1;
    return letters;
  });
}
