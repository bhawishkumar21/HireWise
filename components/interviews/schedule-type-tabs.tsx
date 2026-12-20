"use client";

import { UserRound, UsersRound } from "lucide-react";
import { SlidingTabsNav } from "@/components/ui/sliding-tabs";

const TABS = [
  { href: "/hr/interviews/new", label: "Individual interview", icon: UserRound, exact: true },
  { href: "/hr/interviews/new?type=group", label: "Group interview", icon: UsersRound, exact: true },
];

/** Switch between scheduling one candidate and a group session (same page, ?type=group). */
export function ScheduleTypeTabs({ group }: { group: boolean }) {
  return <SlidingTabsNav tabs={TABS} label="Interview type" active={group ? TABS[1].href : TABS[0].href} />;
}
