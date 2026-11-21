"use client";

import { ArrowUpRight, ChevronRight } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Suspense, type ReactNode } from "react";
import { Logo } from "@/components/brand/logo";
import { ThemeToggle } from "@/components/theme-toggle";
import { findHrItem, HR_NAV } from "@/lib/navigation";
import { MobileDrawer } from "./mobile-drawer";
import { NavLink } from "./nav-link";

/**
 * HR workspace chrome: fixed sidebar on desktop (lg+), off-canvas drawer on
 * tablet and mobile, and a slim top bar with breadcrumb and utilities.
 */
export function HrShell({ children }: { children: ReactNode }) {
  return (
    <div className="min-h-dvh lg:pl-68">
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-68 flex-col border-r border-line bg-surface lg:flex">
        <div className="flex h-16 items-center px-5">
          <Logo href="/hr/dashboard" context="HR" />
        </div>
        <SidebarNav />
        <SidebarFooter />
      </aside>

      <div className="flex min-h-dvh flex-col">
        <Topbar />
        <main id="main" className="flex-1 px-4 py-6 sm:px-6 lg:px-10 lg:py-8">
          <div className="mx-auto w-full max-w-7xl">{children}</div>
        </main>
      </div>
    </div>
  );
}

function SidebarNav({ onNavigate }: { onNavigate?: () => void }) {
  return (
    <nav aria-label="HR workspace" className="flex flex-1 flex-col gap-6 overflow-y-auto px-3 py-4">
      {HR_NAV.map((section) => (
        <div key={section.title}>
          <p className="mb-1.5 px-3 text-[0.6875rem] font-semibold tracking-wider text-fg-subtle uppercase">
            {section.title}
          </p>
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

function SidebarFooter() {
  return (
    <div className="border-t border-line p-3">
      <Link
        href="/portal/apply"
        className="flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium text-fg-muted transition-colors hover:bg-subtle hover:text-fg"
      >
        Candidate portal
        <ArrowUpRight className="ml-auto size-4" aria-hidden />
      </Link>
    </div>
  );
}

/** Breadcrumb tail; reads the URL, so it streams in on dynamic routes. */
function CurrentSection() {
  const current = findHrItem(usePathname());
  if (!current) return null;
  return (
    <>
      <ChevronRight className="size-3.5 text-fg-subtle" aria-hidden />
      <span className="font-semibold text-fg">{current.label}</span>
    </>
  );
}

function Topbar() {
  return (
    <header className="sticky top-0 z-20 flex h-16 items-center gap-3 border-b border-line bg-canvas/85 px-4 backdrop-blur-md sm:px-6 lg:px-10">
      <MobileDrawer label="HR navigation" className="-ml-1 lg:hidden">
        {(close) => (
          <>
            <div className="mb-2 px-2">
              <Logo href="/hr/dashboard" context="HR" />
            </div>
            <SidebarNav onNavigate={close} />
            <Link
              href="/portal/apply"
              onClick={close}
              className="mt-2 flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium text-fg-muted hover:bg-subtle hover:text-fg"
            >
              Candidate portal <ArrowUpRight className="ml-auto size-4" aria-hidden />
            </Link>
          </>
        )}
      </MobileDrawer>

      <div className="lg:hidden">
        <Logo href="/hr/dashboard" />
      </div>

      <nav aria-label="Breadcrumb" className="hidden items-center gap-1.5 text-sm lg:flex">
        <span className="text-fg-subtle">HR workspace</span>
        <Suspense fallback={null}>
          <CurrentSection />
        </Suspense>
      </nav>

      <div className="ml-auto flex items-center gap-1.5">
        <ThemeToggle />
        <span className="ml-1 hidden items-center gap-2 rounded-full border border-line bg-surface py-1 pr-3 pl-1 text-xs font-semibold text-fg-muted sm:inline-flex">
          <span className="inline-flex size-6 items-center justify-center rounded-full bg-brand text-[0.625rem] font-bold text-brand-fg">
            HR
          </span>
          HR workspace
        </span>
      </div>
    </header>
  );
}
