"use client";

import { CalendarDays, LayoutList, UsersRound } from "lucide-react";
import { usePathname } from "next/navigation";
import { Suspense } from "react";
import { SlidingTabsNav } from "@/components/ui/sliding-tabs";

const TABS = [
  { href: "/hr/interviews", label: "List", icon: LayoutList, exact: true },
  { href: "/hr/interviews/calendar", label: "Calendar", icon: CalendarDays, exact: false },
  { href: "/hr/interviews/interviewers", label: "Interviewers", icon: UsersRound, exact: false },
];

/** Sub-navigation for the Interviews section (sliding indicator). */
export function InterviewsTabs() {
  return (
    <Suspense fallback={<SlidingTabsNav tabs={TABS} label="Interviews sections" active={null} />}>
      <ActiveTabs />
    </Suspense>
  );
}

function ActiveTabs() {
  const path = usePathname();
  const active = TABS.find((t) => (t.exact ? path === t.href : path.startsWith(t.href)))?.href ?? null;
  return <SlidingTabsNav tabs={TABS} label="Interviews sections" active={active} />;
}
