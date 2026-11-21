"use client";

import Link from "next/link";
import { Logo } from "@/components/brand/logo";
import { MobileDrawer } from "@/components/layout/mobile-drawer";
import { ThemeToggle } from "@/components/theme-toggle";
import { ButtonLink } from "@/components/ui/button";

const LINKS = [
  { href: "/#capabilities", label: "Capabilities" },
  { href: "/#how-it-works", label: "How it works" },
  { href: "/#audiences", label: "For teams & candidates" },
] as const;

export function MarketingHeader() {
  return (
    <header className="sticky top-0 z-30 border-b border-line/60 bg-canvas/80 backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-7xl items-center gap-6 px-4 sm:px-6 lg:px-8">
        <Logo />
        <nav aria-label="Main" className="hidden items-center gap-1 md:flex">
          {LINKS.map((l) => (
            <Link
              key={l.href}
              href={l.href}
              className="rounded-lg px-3 py-2 text-sm font-medium text-fg-muted transition-colors hover:bg-subtle hover:text-fg"
            >
              {l.label}
            </Link>
          ))}
        </nav>
        <div className="ml-auto flex items-center gap-2">
          <ThemeToggle />
          {/* Wrapper handles visibility: buttonStyles() sets its own display. */}
          <div className="hidden items-center gap-2 sm:flex">
            <ButtonLink href="/portal/apply" variant="ghost" size="sm">
              Browse jobs
            </ButtonLink>
            <ButtonLink href="/hr/dashboard" size="sm">
              HR workspace
            </ButtonLink>
          </div>
          <MobileDrawer label="Site navigation" side="right" className="md:hidden">
            {(close) => (
              <nav aria-label="Main" className="flex flex-col gap-1">
                {LINKS.map((l) => (
                  <Link
                    key={l.href}
                    href={l.href}
                    onClick={close}
                    className="rounded-lg px-3 py-2.5 text-sm font-medium text-fg-muted hover:bg-subtle hover:text-fg"
                  >
                    {l.label}
                  </Link>
                ))}
                <div className="mt-4 flex flex-col gap-2 border-t border-line pt-4">
                  <ButtonLink href="/hr/dashboard" onClick={close}>
                    Open HR workspace
                  </ButtonLink>
                  <ButtonLink href="/portal/apply" variant="secondary" onClick={close}>
                    Browse jobs
                  </ButtonLink>
                </div>
              </nav>
            )}
          </MobileDrawer>
        </div>
      </div>
    </header>
  );
}
