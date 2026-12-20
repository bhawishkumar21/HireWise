"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Suspense } from "react";
import { SoonBadge } from "@/components/ui/badge";
import { cn } from "@/lib/cn";
import { isActive, type NavItem } from "@/lib/navigation";

interface NavLinkProps {
  item: NavItem;
  /** "sidebar" = full-width row; "bar" = compact horizontal tab. */
  variant?: "sidebar" | "bar";
  onNavigate?: () => void;
}

/**
 * Navigation entry. The active state depends on the URL, which is runtime data
 * on dynamic routes (e.g. /hr/jobs/[jobId]); the link is prerendered inactive
 * and the active state streams in behind a Suspense boundary.
 */
export function NavLink(props: NavLinkProps) {
  if (props.item.status === "planned") return <NavLinkView {...props} active={false} />;
  return (
    <Suspense fallback={<NavLinkView {...props} active={false} />}>
      <ActiveNavLink {...props} />
    </Suspense>
  );
}

function ActiveNavLink(props: NavLinkProps) {
  const pathname = usePathname();
  return <NavLinkView {...props} active={isActive(pathname, props.item.href)} />;
}

function NavLinkView({ item, variant = "sidebar", onNavigate, active }: NavLinkProps & { active: boolean }) {
  const Icon = item.icon;

  const base =
    variant === "sidebar"
      ? "group relative flex h-9 items-center gap-3 rounded-lg px-3 text-sm font-medium transition-colors"
      : "relative inline-flex h-9 items-center gap-2 rounded-lg px-3 text-sm font-medium whitespace-nowrap transition-colors";

  if (item.status === "planned") {
    return (
      <span
        aria-disabled="true"
        title={`${item.label} — coming in a later phase`}
        className={cn(base, "cursor-not-allowed text-fg-subtle/80")}
      >
        <Icon className="size-4 shrink-0 opacity-70" aria-hidden />
        <span className="truncate">{item.label}</span>
        {variant === "sidebar" ? (
          <SoonBadge className="ml-auto" />
        ) : (
          <sup className="-ml-1 text-[0.5625rem] font-semibold tracking-wide uppercase" aria-hidden>
            soon
          </sup>
        )}
        <span className="sr-only">(not available yet)</span>
      </span>
    );
  }

  return (
    <Link
      href={item.href}
      onClick={onNavigate}
      aria-current={active ? "page" : undefined}
      className={cn(
        base,
        active
          ? "bg-[linear-gradient(90deg,var(--brand-soft),transparent)] font-semibold text-fg"
          : "text-fg-muted hover:bg-subtle hover:text-fg",
      )}
    >
      {variant === "sidebar" && active && (
        <span
          className="absolute top-1.5 bottom-1.5 -left-3 w-1 origin-center rounded-r-full bg-[linear-gradient(180deg,var(--brand),var(--ai))] shadow-[var(--glow-brand)] motion-safe:animate-[grow-y_0.32s_var(--ease-out)]"
          aria-hidden
        />
      )}
      {variant === "bar" && active && (
        <span className="absolute inset-x-3 -bottom-[13px] h-0.5 origin-center rounded-full bg-[linear-gradient(90deg,var(--brand),var(--ai),var(--pink))] motion-safe:animate-[grow-x_0.32s_var(--ease-out)]" aria-hidden />
      )}
      {/* Bar: icons only from 2xl, so all candidate tabs + the account menu fit at 1280–1535px. */}
      <Icon className={cn("size-4 shrink-0 transition-colors", active && "text-brand-ink", variant === "bar" && "hidden 2xl:block")} aria-hidden />
      <span className="truncate">{item.label}</span>
    </Link>
  );
}
