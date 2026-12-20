import {
  BriefcaseBusiness,
  CalendarClock,
  ChartPie,
  ClipboardList,
  FileSearch,
  FileUser,
  KeyRound,
  Gavel,
  LayoutDashboard,
  ScrollText,
  Search,
  Settings,
  SquareKanban,
  UserCog,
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

/**
 * HR menu: the hiring steps in order, then reports and administration.
 * AI screening is reached from candidate and job pages, not the menu.
 */
export const HR_NAV: NavSection[] = [
  {
    title: "",
    items: [
      { label: "Dashboard", href: "/hr/dashboard", icon: LayoutDashboard, status: "live" },
      { label: "Jobs", href: "/hr/jobs", icon: BriefcaseBusiness, status: "live" },
      { label: "Candidates", href: "/hr/candidates", icon: Users, status: "live" },
      { label: "Recruitment Pipeline", href: "/hr/pipeline", icon: SquareKanban, status: "live" },
      { label: "Interviews", href: "/hr/interviews", icon: CalendarClock, status: "live" },
      { label: "Hiring Decisions", href: "/hr/decisions", icon: Gavel, status: "live" },
      { label: "Reports & Analytics", href: "/hr/reports", icon: ChartPie, status: "live" },
    ],
  },
  {
    title: "Administration",
    items: [
      { label: "User Management", href: "/hr/users", icon: UserCog, status: "live" },
      { label: "Email & Activity Logs", href: "/hr/logs", icon: ScrollText, status: "live" },
      { label: "System Settings", href: "/hr/settings", icon: Settings, status: "live" },
    ],
  },
];

export const CANDIDATE_NAV: NavItem[] = [
  { label: "Dashboard", href: "/portal/dashboard", icon: LayoutDashboard, status: "live" },
  { label: "My Profile", href: "/portal/profile", icon: UserRound, status: "live" },
  { label: "My Resume", href: "/portal/resume", icon: FileUser, status: "live" },
  { label: "Resume Analysis", href: "/portal/resume-analysis", icon: FileSearch, status: "live" },
  { label: "Browse Jobs", href: "/portal/jobs", icon: Search, status: "live" },
  { label: "My Applications", href: "/portal/applications", icon: ClipboardList, status: "live" },
  { label: "My Interviews", href: "/portal/interviews", icon: CalendarClock, status: "live" },
];

/** Interviewer workspace: assigned interviews only (no HR modules). */
export const INTERVIEWER_NAV: NavSection[] = [
  {
    title: "Interviews",
    items: [
      { label: "My interviews", href: "/interviewer/interviews", icon: CalendarClock, status: "live" },
      { label: "Account", href: "/interviewer/account", icon: KeyRound, status: "live" },
    ],
  },
];

export function isActive(pathname: string, href: string): boolean {
  return pathname === href || pathname.startsWith(`${href}/`);
}

export function findHrItem(pathname: string, nav: NavSection[] = HR_NAV): NavItem | undefined {
  return nav.flatMap((s) => s.items).find((i) => isActive(pathname, i.href));
}
