"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import { Logo } from "@/components/brand/logo";
import { ThemeToggle } from "@/components/theme-toggle";
import { CANDIDATE_NAV, CANDIDATE_NOTIFICATIONS } from "@/lib/navigation";
import { MobileDrawer } from "./mobile-drawer";
import { NavLink } from "./nav-link";

/**
 * Candidate portal chrome: a friendlier, top-navigation layout (no sidebar)
 * so the candidate experience reads clearly differently from the HR workspace.
 */
export function PortalShell({ children, account }: { children: ReactNode; account?: ReactNode }) {
  const Bell = CANDIDATE_NOTIFICATIONS.icon;

  return (
    <div className="relative flex min-h-dvh flex-col">
      {/* Soft brand wash behind the top of every candidate page */}
      <div
        className="pointer-events-none absolute inset-x-0 top-0 -z-10 h-[28rem] bg-[radial-gradient(60rem_24rem_at_50%_-6rem,var(--brand-soft),transparent_70%)]"
        aria-hidden
      />

      <header className="sticky top-0 z-20 border-b border-line/70 bg-canvas/80 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-7xl items-center gap-4 px-4 sm:px-6">
          <Logo href="/portal/dashboard" context="Careers" />

          <nav aria-label="Candidate portal" className="ml-4 hidden items-center gap-0.5 xl:flex">
            {CANDIDATE_NAV.map((item) => (
              <NavLink key={item.href} item={item} variant="bar" />
            ))}
          </nav>

          <div className="ml-auto flex items-center gap-1">
            <span
              aria-disabled="true"
              title="Notifications — coming in a later phase"
              className="inline-flex size-9 cursor-not-allowed items-center justify-center rounded-lg text-fg-subtle/70"
            >
              <Bell className="size-[18px]" aria-hidden />
              <span className="sr-only">Notifications (not available yet)</span>
            </span>
            <ThemeToggle />
            {account}
            <MobileDrawer label="Candidate navigation" side="right" className="xl:hidden">
              {(close) => (
                <nav aria-label="Candidate portal" className="flex flex-col gap-0.5">
                  {[...CANDIDATE_NAV, CANDIDATE_NOTIFICATIONS].map((item) => (
                    <NavLink key={item.href} item={item} onNavigate={close} />
                  ))}
                </nav>
              )}
            </MobileDrawer>
          </div>
        </div>
      </header>

      <main id="main" className="flex-1">
        <div className="mx-auto w-full max-w-6xl px-4 py-8 sm:px-6 lg:py-12">{children}</div>
      </main>

      <footer className="border-t border-line">
        <div className="mx-auto flex max-w-6xl flex-col gap-2 px-4 py-6 text-xs text-fg-subtle sm:flex-row sm:items-center sm:px-6">
          <span>HireWise Careers</span>
          <Link href="/" className="hover:text-fg sm:ml-auto">
            About HireWise
          </Link>
        </div>
      </footer>
    </div>
  );
}
