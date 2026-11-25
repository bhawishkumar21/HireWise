import {
  Bell,
  BriefcaseBusiness,
  CalendarClock,
  ChartPie,
  ClipboardList,
  FileUser,
  LayoutDashboard,
  ScanSearch,
  Search,
  Settings,
  SquareKanban,
  UserRound,
  Users,
  type LucideIcon,
} from "lucide-react";

/**
 * Single source of truth for navigation in both workspaces.
 * `planned` items render as disabled "Soon" entries — they are not links —
 * so later phases only need to flip the status and add the route.
 */
export type NavStatus = "live" | "planned";

export interface NavItem {
  label: string;
  href: string;
  icon: LucideIcon;
  status: NavStatus;
}

export interface NavSection {
  title: string;
  items: NavItem[];
}

export const HR_NAV: NavSection[] = [
  {
    title: "Overview",
    items: [{ label: "Dashboard", href: "/hr/dashboard", icon: LayoutDashboard, status: "live" }],
  },
  {
    title: "Recruitment",
    items: [
      { label: "Jobs", href: "/hr/jobs", icon: BriefcaseBusiness, status: "live" },
      { label: "Candidates", href: "/hr/candidates", icon: Users, status: "live" },
      { label: "AI Screening", href: "/hr/screening", icon: ScanSearch, status: "planned" },
    ],
  },
  {
    title: "Hiring",
    items: [
      { label: "Pipeline", href: "/hr/pipeline", icon: SquareKanban, status: "planned" },
      { label: "Interviews", href: "/hr/interviews", icon: CalendarClock, status: "planned" },
    ],
  },
  {
    title: "Insights",
    items: [{ label: "Reports & Analytics", href: "/hr/reports", icon: ChartPie, status: "planned" }],
  },
  {
    title: "Administration",
    items: [{ label: "Settings", href: "/hr/settings", icon: Settings, status: "planned" }],
  },
];

export const CANDIDATE_NAV: NavItem[] = [
  { label: "Dashboard", href: "/portal/dashboard", icon: LayoutDashboard, status: "live" },
  { label: "My Profile", href: "/portal/profile", icon: UserRound, status: "live" },
  { label: "My Resume", href: "/portal/resume", icon: FileUser, status: "live" },
  { label: "Browse Jobs", href: "/portal/jobs", icon: Search, status: "planned" },
  { label: "My Applications", href: "/portal/applications", icon: ClipboardList, status: "planned" },
  { label: "Interviews", href: "/portal/interviews", icon: CalendarClock, status: "planned" },
];

export const CANDIDATE_NOTIFICATIONS: NavItem = {
  label: "Notifications",
  href: "/portal/notifications",
  icon: Bell,
  status: "planned",
};

export function isActive(pathname: string, href: string): boolean {
  return pathname === href || pathname.startsWith(`${href}/`);
}

export function findHrItem(pathname: string): NavItem | undefined {
  return HR_NAV.flatMap((s) => s.items).find((i) => isActive(pathname, i.href));
}
