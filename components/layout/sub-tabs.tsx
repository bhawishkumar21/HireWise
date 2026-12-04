"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { Suspense } from "react";
import { cn } from "@/lib/cn";

export interface SubTab {
  href: string;
  label: string;
}

/** Underlined section tabs. `keep` lists query params carried across tabs (e.g. shared filters). */
export function SubTabs({ tabs, label, keep = [] }: { tabs: SubTab[]; label: string; keep?: string[] }) {
  return (
    <Suspense fallback={<View tabs={tabs} label={label} active={null} query="" />}>
      <Active tabs={tabs} label={label} keep={keep} />
    </Suspense>
  );
}

function Active({ tabs, label, keep }: { tabs: SubTab[]; label: string; keep: string[] }) {
  const path = usePathname();
  const sp = useSearchParams();
  const q = new URLSearchParams();
  for (const k of keep) {
    const v = sp.get(k);
    if (v) q.set(k, v);
  }
  const active = [...tabs].sort((a, b) => b.href.length - a.href.length).find((t) => path === t.href || path.startsWith(`${t.href}/`))?.href ?? null;
  return <View tabs={tabs} label={label} active={active} query={q.toString()} />;
}

function View({ tabs, label, active, query }: { tabs: SubTab[]; label: string; active: string | null; query: string }) {
  return (
    <nav aria-label={label} className="-mx-1 flex gap-1 overflow-x-auto border-b border-line px-1">
      {tabs.map((t) => {
        const on = t.href === active;
        return (
          <Link
            key={t.href}
            href={query ? `${t.href}?${query}` : t.href}
            aria-current={on ? "page" : undefined}
            className={cn(
              "relative inline-flex h-10 shrink-0 items-center px-3 text-sm font-semibold transition-colors",
              on ? "text-brand-ink after:absolute after:inset-x-2 after:-bottom-px after:h-0.5 after:rounded-full after:bg-brand" : "text-fg-muted hover:text-fg",
            )}
          >
            {t.label}
          </Link>
        );
      })}
    </nav>
  );
}
