import { CalendarClock, Check, CircleDashed, Mail, Minus, Sparkles } from "lucide-react";
import { LogoMark } from "@/components/brand/logo";
import type { CSSProperties } from "react";
import { cn } from "@/lib/cn";

/*
 * Hero visual: the HireWise recruitment pipeline with sample (fictional)
 * applicants. The DOM shows the FINAL state — Sara already in Shortlisted —
 * so no-JS and reduced-motion visitors see a complete picture; GSAP plays the
 * move from Screening once on load (landing-motion.tsx).
 */

interface Applicant {
  name: string;
  initials: string;
  meta: string;
  score?: number;
  mover?: boolean;
}

const COLUMNS: { title: string; tone: string; hideBelow?: "sm" | "xl"; items: Applicant[] }[] = [
  {
    title: "Applied",
    tone: "var(--series-1)",
    hideBelow: "sm",
    items: [
      { name: "Ali Raza", initials: "AR", meta: "Applied today" },
      { name: "Hina Tariq", initials: "HT", meta: "Applied today" },
      { name: "Zain Malik", initials: "ZM", meta: "Applied yesterday" },
    ],
  },
  {
    title: "Screening",
    tone: "var(--series-5)",
    items: [{ name: "Ayesha Khan", initials: "AK", meta: "6 yrs experience", score: 74 }],
  },
  {
    title: "Shortlisted",
    tone: "var(--series-3)",
    items: [
      { name: "Bilal Ahmed", initials: "BA", meta: "5 yrs experience", score: 81 },
      { name: "Sara Javed", initials: "SJ", meta: "7 yrs experience", score: 86, mover: true },
    ],
  },
  {
    title: "Interview",
    tone: "var(--series-7)",
    hideBelow: "xl",
    items: [{ name: "Usman Farooq", initials: "UF", meta: "Tue, 11:00" }],
  },
];

const EVIDENCE = [
  { skill: "Node.js", status: "present" },
  { skill: "PostgreSQL", status: "present" },
  { skill: "Docker", status: "related" },
  { skill: "Kubernetes", status: "absent" },
] as const;

export function HeroBoard() {
  return (
    <div className="relative" aria-hidden>
      {/* App frame */}
      <div className="hw-frame hw-fade-up relative overflow-hidden rounded-[1.75rem]" style={{ "--d": "560ms" } as CSSProperties}>
        <div className="flex items-center gap-3 border-b border-line bg-subtle/60 px-4 py-3 sm:px-5">
          <LogoMark className="size-6" />
          <span className="text-sm font-semibold text-fg">Recruitment Pipeline</span>
          <span className="hidden rounded-full border border-line bg-surface px-2.5 py-1 text-xs font-medium text-fg-muted sm:inline">Senior Backend Engineer</span>
          <span className="ml-auto rounded-full bg-surface px-2.5 py-1 text-[0.6875rem] font-medium text-fg-subtle ring-1 ring-line">Sample data</span>
        </div>

        <div className="grid grid-cols-2 gap-3 p-3 sm:grid-cols-3 sm:p-4 xl:grid-cols-4">
          {COLUMNS.map((col) => (
            <section
              key={col.title}
              data-hw="col"
              data-hw-hide
              className={cn(
                "flex min-w-0 flex-col gap-2 rounded-2xl bg-subtle/70 p-2.5",
                col.hideBelow === "sm" && "hidden sm:flex",
                col.hideBelow === "xl" && "hidden xl:flex",
              )}
            >
              <header className="flex items-center gap-2 px-1 pt-0.5 pb-1">
                <span className="size-2 rounded-full" style={{ background: col.tone }} />
                <span className="text-xs font-semibold text-fg">{col.title}</span>
                <span className="ml-auto text-xs text-fg-subtle tabular-nums">{col.items.length}</span>
              </header>
              <ul data-hw={col.title === "Screening" ? "screening-list" : undefined} className="flex flex-col gap-2">
                {col.items.map((a) => (
                  <li
                    key={a.name}
                    data-hw={a.mover ? "mover" : "card"}
                    data-hw-hide
                    className={cn(
                      "rounded-xl border bg-surface p-2.5 shadow-xs",
                      a.mover ? "relative z-10 border-brand/40 ring-2 ring-brand/15" : "border-line",
                    )}
                  >
                    <div className="flex items-center gap-2">
                      <span className="inline-flex size-7 shrink-0 items-center justify-center rounded-full bg-brand-soft text-[0.625rem] font-bold text-brand-ink">{a.initials}</span>
                      <span className="min-w-0">
                        <span className="block truncate text-[0.8125rem] font-semibold text-fg">{a.name}</span>
                        <span className="flex items-center gap-1 truncate text-[0.6875rem] text-fg-subtle">
                          {col.title === "Interview" && <CalendarClock className="size-3" />}
                          {a.meta}
                        </span>
                      </span>
                    </div>
                    {a.score !== undefined && (
                      <div className="mt-2 flex items-center gap-2">
                        <span className="h-1 flex-1 overflow-hidden rounded-full bg-subtle">
                          <span className="block h-full rounded-full bg-ai" style={{ width: `${a.score}%` }} />
                        </span>
                        <span className="text-[0.6875rem] font-bold text-ai-ink tabular-nums">{a.score}%</span>
                      </div>
                    )}
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
        <div className="h-10 sm:h-24 lg:h-32" />
      </div>

      {/* AI screening panel */}
      <div
        data-hw="ai-panel"
        data-hw-hide
        className="hw-frame relative z-20 mx-3 -mt-8 rounded-2xl p-4 sm:absolute sm:right-auto sm:bottom-5 sm:left-6 sm:mx-0 sm:mt-0 sm:w-[21rem] lg:bottom-8 lg:left-10"
      >
        <div className="flex items-center gap-3">
          <ScoreDial value={86} />
          <div className="min-w-0">
            <p className="flex items-center gap-1 text-[0.6875rem] font-semibold text-ai-ink">
              <Sparkles className="size-3" /> AI screening
            </p>
            <p className="truncate text-sm font-bold text-fg">Sara Javed</p>
            <p className="text-xs text-fg-muted">Strong match for this job</p>
          </div>
        </div>
        <ul className="mt-3 grid grid-cols-2 gap-1.5">
          {EVIDENCE.map((e) => (
            <li
              key={e.skill}
              className={cn(
                "flex items-center gap-1.5 rounded-lg px-2 py-1.5 text-[0.6875rem] font-medium",
                e.status === "present" && "bg-success-soft text-success-ink",
                e.status === "related" && "bg-warning-soft text-warning-ink",
                e.status === "absent" && "bg-subtle text-fg-subtle",
              )}
            >
              {e.status === "present" ? <Check className="size-3" strokeWidth={3} /> : e.status === "related" ? <CircleDashed className="size-3" /> : <Minus className="size-3" />}
              {e.skill}
            </li>
          ))}
        </ul>
        <p className="mt-2.5 text-[0.6875rem] leading-snug text-fg-subtle">Scored against your job&apos;s weights. Advisory: your team makes the call.</p>
      </div>
      {/* Email queued notice (appears after the move) */}
      <div
        data-hw="toast"
        data-hw-hide
        className="relative z-20 mx-3 mt-3 flex items-start gap-2.5 rounded-2xl border border-line bg-surface-raised p-3 shadow-lg sm:absolute sm:right-6 sm:bottom-6 sm:mx-0 sm:mt-0 sm:max-w-[17rem] lg:right-10 lg:bottom-10"
      >
        <span className="inline-flex size-8 shrink-0 items-center justify-center rounded-full bg-success-soft text-success-ink">
          <Mail className="size-4" />
        </span>
        <span>
          <span className="block text-xs font-semibold text-fg">Shortlisted email queued</span>
          <span className="block text-[0.6875rem] leading-snug text-fg-muted">Sara Javed will hear from you automatically.</span>
        </span>
      </div>

    </div>
  );
}

/** Score ring whose stroke and number GSAP fills from 0 on load. */
function ScoreDial({ value }: { value: number }) {
  return (
    <div className="relative size-14 shrink-0">
      <svg viewBox="0 0 56 56" className="size-14 -rotate-90">
        <circle cx="28" cy="28" r="24" fill="none" stroke="var(--subtle)" strokeWidth="5" />
        <circle
          data-hw="ring"
          cx="28"
          cy="28"
          r="24"
          fill="none"
          stroke="var(--ai)"
          strokeWidth="5"
          strokeLinecap="round"
          pathLength={100}
          strokeDasharray="100"
          strokeDashoffset={100 - value}
        />
      </svg>
      <span data-hw="score" data-value={value} className="absolute inset-0 flex items-center justify-center text-sm font-bold text-fg tabular-nums">
        {value}
      </span>
    </div>
  );
}
