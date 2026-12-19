"use client";

import { usePathname, useSearchParams } from "next/navigation";
import { Suspense } from "react";
import { SlidingTabsNav, type SlidingTab } from "@/components/ui/sliding-tabs";

export type SubTab = SlidingTab;

/** Section tabs with a sliding indicator. `keep` lists query params carried across tabs (e.g. shared filters). */
export function SubTabs({ tabs, label, keep = [] }: { tabs: SubTab[]; label: string; keep?: string[] }) {
  return (
    <Suspense fallback={<SlidingTabsNav tabs={tabs} label={label} active={null} />}>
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
  return <SlidingTabsNav tabs={tabs} label={label} active={active} query={q.toString()} />;
}
