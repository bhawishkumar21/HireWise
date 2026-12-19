"use client";

import { ArrowUpRight, ChevronRight } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Suspense, type ReactNode } from "react";
import { Logo } from "@/components/brand/logo";
import { ThemeToggle } from "@/components/theme-toggle";
import { findHrItem, HR_NAV, INTERVIEWER_NAV, type NavSection } from "@/lib/navigation";
import { MobileDrawer } from "./mobile-drawer";
import { NavLink } from "./nav-link";

type Workspace = "hr" | "interviewer";

const WORKSPACES: Record<Workspace, { nav: NavSection[]; home: string; context: string; label: string; footer: boolean }> = {
  hr: { nav: HR_NAV, home: "/hr/dashboard", context: "HR", label: "HR workspace", footer: true },
  interviewer: { nav: INTERVIEWER_NAV, home: "/interviewer/interviews", context: "Interviews", label: "Interviewer workspace", footer: false },
};

/**
 * Workspace chrome (HR and interviewer): fixed sidebar on desktop (lg+),
 * off-canvas drawer on tablet and mobile, and a slim top bar with breadcrumb
 * and utilities.
 */
export function HrShell({ children, account, workspace = "hr" }: { children: ReactNode; account?: ReactNode; workspace?: Workspace }) {
  const ws = WORKSPACES[workspace];
  return (
    <div className="relative isolate min-h-dvh lg:pl-68">
      <Atmosphere />
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-68 flex-col overflow-hidden border-r border-line bg-surface lg:flex">
        <div className="pointer-events-none absolute inset-x-0 top-0 h-72 bg-[radial-gradient(24rem_14rem_at_0%_0%,var(--brand-soft),transparent_70%)]" aria-hidden />
        <div className="relative flex h-16 items-center px-5">
          <Logo href={ws.home} context={ws.context} />
        </div>
        <SidebarNav nav={ws.nav} label={ws.label} />
        {ws.footer && <SidebarFooter />}
      </aside>

      <div className="flex min-h-dvh flex-col">
        <Topbar account={account} workspace={workspace} />
        <main id="main" className="flex-1 px-4 py-6 sm:px-6 lg:px-10 lg:py-8">
          <div className="app-enter mx-auto w-full max-w-7xl">{children}</div>
        </main>
      </div>
    </div>
  );
}

function SidebarNav({ onNavigate, nav, label }: { onNavigate?: () => void; nav: NavSection[]; label: string }) {
  return (
    <nav aria-label={label} className="relative flex flex-1 flex-col gap-6 overflow-y-auto px-3 py-4">
      {nav.map((section) => (
        <div key={section.title}>
          {section.title && (
            <p className="mb-1.5 px-3 text-xs font-medium text-fg-subtle">
              {section.title}
            </p>
          )}
          <ul className="flex flex-col gap-0.5">
            {section.items.map((item) => (
              <li key={item.href}>
                <NavLink item={item} onNavigate={onNavigate} />
              </li>
            ))}
          </ul>
        </div>
      ))}
    </nav>
  );
}

/** Faint purple/blue lighting behind the workspace (dark theme only, via --atmosphere). */
export function Atmosphere() {
  return (
    <div className="pointer-events-none fixed inset-0 -z-10 overflow-hidden opacity-[var(--atmosphere)]" aria-hidden>
      <div className="absolute -top-64 right-[-10%] h-[38rem] w-[48rem] rounded-full bg-[radial-gradient(closest-side,color-mix(in_srgb,var(--brand)_13%,transparent),transparent)]" />
      <div className="absolute top-[30%] -left-48 h-[34rem] w-[34rem] rounded-full bg-[radial-gradient(closest-side,color-mix(in_srgb,var(--ai)_8%,transparent),transparent)]" />
    </div>
  );
}

/** Secondary links, kept out of the main menu. */
const FOOTER_LINKS = [
  { href: "/portal/jobs", label: "Candidate portal", icon: ArrowUpRight },
];

function FooterLinks({ onNavigate }: { onNavigate?: () => void }) {
  return (
    <ul className="flex flex-col gap-0.5">
      {FOOTER_LINKS.map(({ href, label, icon: Icon }) => (
        <li key={href}>
          <Link
            href={href}
            onClick={onNavigate}
            className="flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium text-fg-muted transition-colors hover:bg-subtle hover:text-fg"
          >
            {label}
            <Icon className="ml-auto size-4" aria-hidden />
          </Link>
        </li>
      ))}
    </ul>
  );
}

function SidebarFooter() {
  return (
    <div className="relative border-t border-line p-3">
      <FooterLinks />
    </div>
  );
}

/** Breadcrumb tail; reads the URL, so it streams in on dynamic routes. */
function CurrentSection({ nav }: { nav: NavSection[] }) {
  const current = findHrItem(usePathname(), nav);
  if (!current) return null;
  return (
    <>
      <ChevronRight className="size-3.5 text-fg-subtle" aria-hidden />
      <span className="font-semibold text-fg">{current.label}</span>
    </>
  );
}

function Topbar({ account, workspace }: { account?: ReactNode; workspace: Workspace }) {
  const ws = WORKSPACES[workspace];
  return (
    <header className="glass sticky top-0 z-20 flex h-16 items-center gap-3 border-b px-4 sm:px-6 lg:px-10">
      <MobileDrawer label={`${ws.label} navigation`} className="-ml-1 lg:hidden">
        {(close) => (
          <>
            <div className="mb-2 px-2">
              <Logo href={ws.home} context={ws.context} />
            </div>
            <SidebarNav onNavigate={close} nav={ws.nav} label={ws.label} />
            {ws.footer && (
              <div className="mt-2 border-t border-line pt-2">
                <FooterLinks onNavigate={close} />
              </div>
            )}
          </>
        )}
      </MobileDrawer>

      <div className="lg:hidden">
        <Logo href={ws.home} />
      </div>

      <nav aria-label="Breadcrumb" className="hidden items-center gap-1.5 text-sm lg:flex">
        <span className="text-fg-subtle">{ws.label}</span>
        <Suspense fallback={null}>
          <CurrentSection nav={ws.nav} />
        </Suspense>
      </nav>

      <div className="ml-auto flex items-center gap-1.5">
        <ThemeToggle />
        {account}
      </div>
    </header>
  );
}
