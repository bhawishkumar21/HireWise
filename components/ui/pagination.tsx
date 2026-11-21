import { ChevronLeft, ChevronRight } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { cn } from "@/lib/cn";

interface PaginationProps {
  page: number;
  pageSize: number;
  total: number;
  /** Route the links point at, e.g. "/hr/jobs". */
  pathname: string;
  /** Current query params (filters, sort) to preserve across pages. */
  params: Record<string, string>;
  /** Noun for the summary line, e.g. "jobs". */
  noun: string;
}

/** Link-based pagination: every page is a shareable URL and works without JS. */
export function Pagination({ page, pageSize, total, pathname, params, noun }: PaginationProps) {
  const pages = Math.max(1, Math.ceil(total / pageSize));
  const current = Math.min(page, pages);
  const first = total === 0 ? 0 : (current - 1) * pageSize + 1;
  const last = Math.min(current * pageSize, total);

  const href = (p: number) => {
    const sp = new URLSearchParams(params);
    if (p > 1) sp.set("page", String(p));
    else sp.delete("page");
    const qs = sp.toString();
    return qs ? `${pathname}?${qs}` : pathname;
  };

  return (
    <nav
      aria-label="Pagination"
      className="flex flex-col items-center justify-between gap-3 border-t border-line px-5 py-3 text-[0.8125rem] sm:flex-row sm:px-6"
    >
      <p className="text-fg-subtle">
        {total === 0 ? (
          `No ${noun}`
        ) : (
          <>
            Showing <span className="font-semibold text-fg tabular-nums">{first}</span>–
            <span className="font-semibold text-fg tabular-nums">{last}</span> of{" "}
            <span className="font-semibold text-fg tabular-nums">{total}</span> {noun}
          </>
        )}
      </p>
      {pages > 1 && (
        <div className="flex items-center gap-1">
          <PageLink href={href(current - 1)} disabled={current <= 1} label="Previous page">
            <ChevronLeft className="size-4" aria-hidden />
          </PageLink>
          {pageWindow(current, pages).map((p, i) =>
            p === null ? (
              <span key={`gap-${i}`} className="px-1 text-fg-subtle" aria-hidden>
                …
              </span>
            ) : (
              <PageLink key={p} href={href(p)} active={p === current} label={`Page ${p}`}>
                {p}
              </PageLink>
            ),
          )}
          <PageLink href={href(current + 1)} disabled={current >= pages} label="Next page">
            <ChevronRight className="size-4" aria-hidden />
          </PageLink>
        </div>
      )}
    </nav>
  );
}

function PageLink({
  href,
  children,
  label,
  active,
  disabled,
}: {
  href: string;
  children: ReactNode;
  label: string;
  active?: boolean;
  disabled?: boolean;
}) {
  const cls = cn(
    "inline-flex h-8 min-w-8 items-center justify-center rounded-md px-2 font-semibold tabular-nums transition-colors",
    active ? "bg-brand text-brand-fg" : "text-fg-muted hover:bg-subtle hover:text-fg",
  );
  if (disabled) {
    return (
      <span aria-disabled="true" aria-label={label} className={cn(cls, "pointer-events-none opacity-40")}>
        {children}
      </span>
    );
  }
  return (
    <Link href={href} scroll={false} aria-label={label} aria-current={active ? "page" : undefined} className={cls}>
      {children}
    </Link>
  );
}

/** 1 … 4 5 6 … 12 */
function pageWindow(current: number, pages: number): (number | null)[] {
  if (pages <= 7) return Array.from({ length: pages }, (_, i) => i + 1);
  const set = new Set([1, pages, current - 1, current, current + 1]);
  const sorted = [...set].filter((p) => p >= 1 && p <= pages).sort((a, b) => a - b);
  const out: (number | null)[] = [];
  sorted.forEach((p, i) => {
    if (i > 0 && p - sorted[i - 1] > 1) out.push(null);
    out.push(p);
  });
  return out;
}
