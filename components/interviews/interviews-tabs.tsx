"use client";

import { CalendarDays, LayoutList, UsersRound } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Suspense } from "react";
import { cn } from "@/lib/cn";

const TABS = [
  { href: "/hr/interviews", label: "Overview", icon: LayoutList, exact: true },
  { href: "/hr/interviews/calendar", label: "Calendar", icon: CalendarDays, exact: false },
  { href: "/hr/interviews/interviewers", label: "Interviewers", icon: UsersRound, exact: false },
];

/** Sub-navigation for the Interviews section. */
export function InterviewsTabs() {
  return (
    <Suspense fallback={<TabsView active={null} />}>
      <ActiveTabs />
    </Suspense>
  );
}

function ActiveTabs() {
  const path = usePathname();
  const active = TABS.find((t) => (t.exact ? path === t.href : path.startsWith(t.href)))?.href ?? null;
  return <TabsView active={active} />;
}

function TabsView({ active }: { active: string | null }) {
  return (
    <nav aria-label="Interviews sections" className="-mx-1 flex gap-1 overflow-x-auto border-b border-line px-1">
      {TABS.map((t) => {
        const on = t.href === active;
        return (
          <Link
            key={t.href}
            href={t.href}
            aria-current={on ? "page" : undefined}
            className={cn(
              "relative inline-flex h-10 shrink-0 items-center gap-2 px-3 text-sm font-semibold transition-colors",
              on ? "text-brand-ink after:absolute after:inset-x-2 after:-bottom-px after:h-0.5 after:rounded-full after:bg-brand" : "text-fg-muted hover:text-fg",
            )}
          >
            <t.icon className="size-4" aria-hidden />
            {t.label}
          </Link>
        );
      })}
    </nav>
  );
}
