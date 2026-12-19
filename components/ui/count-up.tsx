"use client";

import gsap from "gsap";
import { useEffect, useRef } from "react";

/**
 * A number that counts up once when it first scrolls into view.
 * The final value is rendered on the server (correct without JavaScript and
 * no hydration mismatch); the animation only rewrites the text node, so React
 * state never changes. Skipped entirely under prefers-reduced-motion.
 */
export function CountUp({ value, className, duration = 1.1 }: { value: number; className?: string; duration?: number }) {
  const ref = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el || value <= 0) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const format = (n: number) => Math.round(n).toLocaleString("en");
    const counter = { v: 0 };
    let tween: gsap.core.Tween | null = null;
    const io = new IntersectionObserver(
      ([entry]) => {
        if (!entry?.isIntersecting) return;
        io.disconnect();
        el.textContent = format(0);
        tween = gsap.to(counter, {
          v: value,
          duration,
          ease: "power3.out",
          onUpdate: () => {
            el.textContent = format(counter.v);
          },
          onComplete: () => {
            el.textContent = format(value);
          },
        });
      },
      { threshold: 0.4 },
    );
    io.observe(el);
    return () => {
      io.disconnect();
      tween?.kill();
      el.textContent = format(value);
    };
  }, [value, duration]);

  return (
    <span ref={ref} className={className}>
      {value.toLocaleString("en")}
    </span>
  );
}
