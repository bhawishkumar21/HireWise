"use client";

import type { LucideIcon } from "lucide-react";
import Link from "next/link";
import { useLayoutEffect, useRef, useState, type KeyboardEvent } from "react";
import { cn } from "@/lib/cn";

/*
 * Tabs with an active indicator that slides from the previous tab to the new
 * one (micro-interaction + 60fps-animation skills).
 *
 *  - The indicator is one absolutely positioned bar moved with
 *    transform: translateX() scaleX() — compositor-only, no layout per frame.
 *  - It moves the moment a tab is clicked (optimistic), before the route
 *    finishes loading, then follows the real URL.
 *  - Arrow keys, Home and End move focus between tabs; Tab/Enter still work.
 *  - Reduced motion: the global net in globals.css shortens the transition to
 *    ~0ms, so the indicator jumps instead of sliding.
 */

export interface SlidingTab {
  href: string;
  label: string;
  icon?: LucideIcon;
}

const BASE = 100; // indicator's untransformed width in px; scaled to each tab

export function SlidingTabsNav({ tabs, active, label, query = "" }: { tabs: SlidingTab[]; active: string | null; label: string; query?: string }) {
  const navRef = useRef<HTMLElement>(null);
  const barRef = useRef<HTMLSpanElement>(null);
  // Optimistic selection, only honoured while the URL still shows the tab it was clicked from.
  const [pending, setPending] = useState<{ from: string | null; to: string } | null>(null);
  const current = pending && pending.from === active ? pending.to : active;

  useLayoutEffect(() => {
    const nav = navRef.current;
    const bar = barRef.current;
    if (!nav || !bar) return;
    const place = (animate: boolean) => {
      const el = nav.querySelector<HTMLElement>(`[data-tab="${CSS.escape(current ?? "")}"]`);
      if (!el) {
        bar.style.opacity = "0";
        return;
      }
      if (!animate) bar.style.transition = "none";
      bar.style.opacity = "1";
      bar.style.transform = `translateX(${el.offsetLeft + 8}px) scaleX(${Math.max(0, el.offsetWidth - 16) / BASE})`;
      if (!animate) {
        void bar.offsetWidth; // commit the jump before re-enabling the transition
        bar.style.transition = "";
      }
    };
    const first = bar.dataset.placed !== "1";
    place(!first);
    bar.dataset.placed = "1";
    const ro = new ResizeObserver(() => place(false));
    ro.observe(nav);
    return () => ro.disconnect();
  }, [current]);

  function onKeyDown(e: KeyboardEvent<HTMLElement>) {
    const links = Array.from(navRef.current?.querySelectorAll<HTMLAnchorElement>("a[data-tab]") ?? []);
    const i = links.indexOf(document.activeElement as HTMLAnchorElement);
    if (i < 0) return;
    const next = e.key === "ArrowRight" ? i + 1 : e.key === "ArrowLeft" ? i - 1 : e.key === "Home" ? 0 : e.key === "End" ? links.length - 1 : null;
    if (next === null) return;
    e.preventDefault();
    links[(next + links.length) % links.length]?.focus();
  }

  return (
    <nav ref={navRef} aria-label={label} onKeyDown={onKeyDown} className="relative -mx-1 flex gap-1 overflow-x-auto border-b border-line px-1 [scrollbar-width:none]">
      {tabs.map((t) => {
        const on = t.href === current;
        return (
          <Link
            key={t.href}
            href={query ? `${t.href}?${query}` : t.href}
            data-tab={t.href}
            aria-current={t.href === active ? "page" : undefined}
            onClick={() => t.href !== active && setPending({ from: active, to: t.href })}
            className={cn(
              "relative inline-flex h-11 shrink-0 items-center gap-2 rounded-t-lg px-3 text-sm font-semibold transition-colors duration-200",
              on ? "text-fg" : "text-fg-muted hover:text-fg",
            )}
          >
            {t.icon && <t.icon className={cn("size-4 transition-colors duration-200", on ? "text-brand-ink" : "text-fg-subtle")} aria-hidden />}
            {t.label}
          </Link>
        );
      })}
      <span
        ref={barRef}
        aria-hidden
        className="pointer-events-none absolute bottom-0 left-0 h-[3px] origin-left rounded-full bg-[linear-gradient(90deg,var(--brand),var(--ai)_60%,var(--pink))] shadow-[0_0_12px_color-mix(in_srgb,var(--brand)_55%,transparent)] opacity-0 transition-[transform,opacity] duration-[420ms] ease-[cubic-bezier(0.22,1,0.36,1)]"
        style={{ width: BASE }}
      />
    </nav>
  );
}

/*
 * Segmented control (equal-width options). The thumb only needs
 * translateX(index × 100%), so nothing is measured.
 */
export function SegmentedControl<T extends string>({
  options,
  value,
  onChange,
  label,
  className,
}: {
  options: { value: T; label: string }[];
  value: T;
  onChange: (v: T) => void;
  label: string;
  className?: string;
}) {
  const index = Math.max(0, options.findIndex((o) => o.value === value));
  function onKeyDown(e: KeyboardEvent<HTMLDivElement>) {
    const d = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
    if (!d) return;
    e.preventDefault();
    const group = e.currentTarget;
    const next = options[(index + d + options.length) % options.length];
    if (next) onChange(next.value);
    requestAnimationFrame(() => group.querySelector<HTMLButtonElement>('[aria-checked="true"]')?.focus());
  }
  return (
    <div
      role="radiogroup"
      aria-label={label}
      onKeyDown={onKeyDown}
      className={cn("relative grid rounded-full border border-line-strong bg-surface p-1", className)}
      style={{ gridTemplateColumns: `repeat(${options.length}, minmax(0, 1fr))` }}
    >
      <span
        aria-hidden
        className="pointer-events-none absolute inset-y-1 left-1 rounded-full bg-[linear-gradient(135deg,var(--brand),color-mix(in_srgb,var(--brand)_55%,var(--ai)))] shadow-[var(--glow-brand)] transition-transform duration-[380ms] ease-[cubic-bezier(0.22,1,0.36,1)]"
        style={{ width: `calc((100% - 0.5rem) / ${options.length})`, transform: `translateX(${index * 100}%)` }}
      />
      {options.map((o) => {
        const on = o.value === value;
        return (
          <button
            key={o.value}
            type="button"
            role="radio"
            aria-checked={on}
            tabIndex={on ? 0 : -1}
            onClick={() => onChange(o.value)}
            className={cn(
              "relative z-10 h-8 cursor-pointer rounded-full px-3.5 text-[0.8125rem] font-semibold transition-colors duration-200",
              on ? "text-white" : "text-fg-muted hover:text-fg",
            )}
          >
            {o.label}
          </button>
        );
      })}
    </div>
  );
}
