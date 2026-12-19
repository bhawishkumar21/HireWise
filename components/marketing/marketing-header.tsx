"use client";

import { BriefcaseBusiness, ChevronDown, ClipboardCheck, UserRound } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Logo } from "@/components/brand/logo";
import { MobileDrawer } from "@/components/layout/mobile-drawer";
import { ThemeToggle } from "@/components/theme-toggle";
import { ButtonLink } from "@/components/ui/button";
import { cn } from "@/lib/cn";

const LINKS = [
  { id: "roles", label: "Roles" },
  { id: "how-it-works", label: "How it works" },
  { id: "ai", label: "AI screening" },
  { id: "interviews", label: "Interviews" },
] as const;

/** Existing sign-in routes for each kind of account. */
const SIGN_IN = [
  { href: "/hr-sign-in", label: "HR team", hint: "Jobs, candidates and hiring", icon: BriefcaseBusiness },
  { href: "/interviewer-sign-in", label: "Interviewer", hint: "Your interviews and feedback", icon: ClipboardCheck },
  { href: "/portal/sign-in", label: "Candidate", hint: "Your applications and profile", icon: UserRound },
] as const;

export function MarketingHeader() {
  const onHome = usePathname() === "/";
  const [scrolled, setScrolled] = useState(false);
  const [active, setActive] = useState<string | null>(null);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  // Highlight the section in view (home page only).
  useEffect(() => {
    if (!onHome) return;
    const sections = LINKS.map((l) => document.getElementById(l.id)).filter((x): x is HTMLElement => !!x);
    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) if (e.isIntersecting) setActive(e.target.id);
      },
      { rootMargin: "-45% 0px -50% 0px" },
    );
    sections.forEach((s) => io.observe(s));
    return () => io.disconnect();
  }, [onHome]);

  const href = (id: string) => (onHome ? `#${id}` : `/#${id}`);

  return (
    <header
      className={cn(
        "sticky top-0 z-40 border-b transition-[background-color,border-color] duration-300",
        scrolled ? "glass" : "border-transparent bg-transparent",
      )}
    >
      <div className="mx-auto flex h-16 max-w-7xl items-center gap-4 px-4 sm:px-6 lg:h-[4.5rem] lg:px-8">
        <Logo />
        <nav aria-label="Main" className="ml-6 hidden items-center gap-0.5 lg:flex">
          {LINKS.map((l) => (
            <Link
              key={l.id}
              href={href(l.id)}
              aria-current={active === l.id ? "true" : undefined}
              className={cn(
                "relative rounded-lg px-3 py-2 text-sm font-medium transition-colors",
                active === l.id ? "text-fg" : "text-fg-muted hover:text-fg",
              )}
            >
              {l.label}
              <span
                className={cn(
                  "absolute inset-x-3 -bottom-px h-0.5 origin-left rounded-full bg-brand transition-transform duration-300",
                  active === l.id ? "scale-x-100" : "scale-x-0",
                )}
                aria-hidden
              />
            </Link>
          ))}
        </nav>

        <div className="ml-auto flex items-center gap-1.5">
          <ThemeToggle />
          <div className="hidden items-center gap-1.5 sm:flex">
            <SignInMenu />
            <ButtonLink href="/hr/dashboard" size="sm" className="hw-btn">
              Get started
            </ButtonLink>
          </div>
          <MobileDrawer label="Site navigation" side="right" className="lg:hidden">
            {(close) => (
              <nav aria-label="Main" className="flex flex-col gap-1">
                {LINKS.map((l) => (
                  <Link
                    key={l.id}
                    href={href(l.id)}
                    onClick={close}
                    className="rounded-lg px-3 py-3 text-base font-medium text-fg-muted hover:bg-subtle hover:text-fg"
                  >
                    {l.label}
                  </Link>
                ))}
                <div className="mt-4 flex flex-col gap-2 border-t border-line pt-4">
                  <ButtonLink href="/hr/dashboard" onClick={close} size="lg">
                    Get started
                  </ButtonLink>
                  <p className="mt-2 px-1 text-xs font-semibold text-fg-subtle">Log in</p>
                  {SIGN_IN.map((s) => (
                    <ButtonLink key={s.href} href={s.href} variant="secondary" onClick={close}>
                      <s.icon className="size-4" aria-hidden /> {s.label}
                    </ButtonLink>
                  ))}
                </div>
              </nav>
            )}
          </MobileDrawer>
        </div>
      </div>
    </header>
  );
}

/** "Log in" with a choice of account type; closes on outside click, Escape and selection. */
function SignInMenu() {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      if (!ref.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpen(false);
        buttonRef.current?.focus();
      }
    };
    document.addEventListener("pointerdown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <div ref={ref} className="relative">
      <button
        ref={buttonRef}
        type="button"
        aria-expanded={open}
        aria-controls="sign-in-menu"
        onClick={() => setOpen((o) => !o)}
        className="hw-btn inline-flex h-8 items-center gap-1 rounded-lg px-3 text-sm font-semibold text-fg-muted hover:bg-subtle hover:text-fg"
      >
        Log in
        <ChevronDown className={cn("size-3.5 transition-transform duration-200", open && "rotate-180")} aria-hidden />
      </button>
      <div
        id="sign-in-menu"
        hidden={!open}
        className="glass absolute right-0 mt-2 w-64 origin-top-right rounded-2xl border p-1.5 shadow-lg motion-safe:animate-[rise_0.2s_var(--ease-out)]"
      >
        {SIGN_IN.map((s) => (
          <Link
            key={s.href}
            href={s.href}
            onClick={() => setOpen(false)}
            className="flex items-start gap-3 rounded-xl px-3 py-2.5 transition-colors hover:bg-subtle"
          >
            <span className="mt-0.5 inline-flex size-8 shrink-0 items-center justify-center rounded-lg bg-brand-soft text-brand-ink">
              <s.icon className="size-4" aria-hidden />
            </span>
            <span>
              <span className="block text-sm font-semibold text-fg">{s.label}</span>
              <span className="block text-xs text-fg-muted">{s.hint}</span>
            </span>
          </Link>
        ))}
      </div>
    </div>
  );
}
