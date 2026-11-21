import Link from "next/link";

/**
 * HireWise mark: an "H" whose crossbar rises into a check — a hire, approved.
 * Drawn on a rounded tile in the brand colour; scales cleanly from 16px up.
 */
export function LogoMark({ className = "size-8" }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={className} aria-hidden>
      <rect width="32" height="32" rx="9" className="fill-brand" />
      <path
        d="M10 8.5v15M22 8.5v15"
        className="stroke-brand-fg"
        strokeWidth="3"
        strokeLinecap="round"
        fill="none"
      />
      <path
        d="M10 17.2l3.6 3 8.4-7.4"
        className="stroke-brand-fg"
        strokeWidth="3"
        strokeLinecap="round"
        strokeLinejoin="round"
        fill="none"
      />
    </svg>
  );
}

export function Wordmark({ className = "" }: { className?: string }) {
  return (
    <span className={`text-[1.0625rem] leading-none font-bold tracking-[-0.03em] text-fg ${className}`}>
      Hire<span className="text-brand-ink">Wise</span>
    </span>
  );
}

interface LogoProps {
  href?: string;
  /** Small context label after the wordmark, e.g. "HR" or "Careers". */
  context?: string;
  className?: string;
}

export function Logo({ href = "/", context, className = "" }: LogoProps) {
  return (
    <Link
      href={href}
      className={`group inline-flex items-center gap-2.5 rounded-lg ${className}`}
      aria-label={context ? `HireWise ${context} home` : "HireWise home"}
    >
      <LogoMark className="size-8 transition-transform duration-300 group-hover:-rotate-6" />
      <Wordmark />
      {context && (
        <span className="rounded-md border border-line bg-subtle px-1.5 py-0.5 text-[0.6875rem] font-semibold tracking-wide text-fg-muted uppercase">
          {context}
        </span>
      )}
    </Link>
  );
}
