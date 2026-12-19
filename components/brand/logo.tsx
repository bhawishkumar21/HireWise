import Link from "next/link";

/**
 * HireWise mark: an "H" whose crossbar rises into a check — a hire, approved.
 * Purple → blue gradient tile with a soft top highlight.
 */
export function LogoMark({ className = "size-8" }: { className?: string }) {
  return (
    <span
      className={`relative inline-flex shrink-0 items-center justify-center overflow-hidden rounded-[30%] bg-[linear-gradient(140deg,var(--brand)_10%,var(--ai)_95%)] shadow-[inset_0_1px_0_rgba(255,255,255,0.3),var(--glow-brand)] ${className}`}
      aria-hidden
    >
      <svg viewBox="0 0 32 32" className="relative size-full">
        <path d="M10 8.5v15M22 8.5v15" stroke="#fff" strokeWidth="3" strokeLinecap="round" fill="none" />
        <path d="M10 17.2l3.6 3 8.4-7.4" stroke="#fff" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" fill="none" />
      </svg>
    </span>
  );
}

export function Wordmark({ className = "" }: { className?: string }) {
  return (
    <span className={`font-display text-[1.125rem] leading-none font-bold tracking-[-0.035em] text-fg ${className}`}>
      Hire<span className="text-gradient">Wise</span>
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
        <span className="rounded-md border border-line bg-subtle px-1.5 py-0.5 text-[0.6875rem] font-semibold text-fg-muted">
          {context}
        </span>
      )}
    </Link>
  );
}
