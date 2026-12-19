"use client";

import { ArrowUpRight, BriefcaseBusiness, CalendarClock, Check, ChevronDown, ClipboardCheck, FileText, MapPin, Search, Sparkles, UserRound, Video } from "lucide-react";
import Link from "next/link";
import { useCallback, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { cn } from "@/lib/cn";

type Role = {
  key: string;
  title: string;
  short: string;
  tone: string;
  icon: typeof BriefcaseBusiness;
  href: string;
  cta: string;
  points: string[];
  preview: ReactNode;
};

/* Only features that exist in HireWise today. */
const ROLES: Role[] = [
  {
    key: "hr",
    title: "For HR teams",
    short: "Run every opening from job post to final decision in one workspace.",
    tone: "var(--tone-1)",
    icon: BriefcaseBusiness,
    href: "/hr-sign-in",
    cta: "Sign in to the HR workspace",
    points: [
      "Create and publish jobs",
      "Review every applicant and their CV",
      "AI resume screening with evidence",
      "Drag candidates through the pipeline",
      "Schedule interviews and assign interviewers",
      "Review interview feedback",
      "Make and record hiring decisions",
      "Track progress in reports",
    ],
    preview: <HrPreview />,
  },
  {
    key: "interviewer",
    title: "For interviewers",
    short: "See only the interviews assigned to you, and give structured feedback.",
    tone: "var(--tone-3)",
    icon: ClipboardCheck,
    href: "/interviewer-sign-in",
    cta: "Interviewer sign in",
    points: [
      "Your assigned interviews, by day",
      "Candidate profile and CV",
      "Date, time, round and instructions",
      "Join the meeting link",
      "Submit structured feedback",
      "Revisit your past evaluations",
    ],
    preview: <InterviewerPreview />,
  },
  {
    key: "candidate",
    title: "For candidates",
    short: "Find a role, apply with your resume and always know where you stand.",
    tone: "var(--tone-2)",
    icon: UserRound,
    href: "/portal/jobs",
    cta: "Browse open roles",
    points: [
      "Discover open jobs",
      "Read full job descriptions",
      "Apply with your resume",
      "Keep your profile and resume up to date",
      "Track each application's progress",
      "See your scheduled interviews",
    ],
    preview: <CandidatePreview />,
  },
];

/*
 * Three role panels, inspired by expanding-tab layouts: hover (or focus) a
 * panel and it widens while the others narrow; its light brightens and the
 * feature list and a mini dashboard slide in. Touch and small screens get a
 * tap-to-open accordion instead — nothing depends on hover.
 */
export function RolePanels() {
  const [active, setActive] = useState<number | null>(null);
  const [mobileOpen, setMobileOpen] = useState<number | null>(0);
  const canHover = useRef<boolean | null>(null);
  const hoverOk = useCallback(() => {
    if (canHover.current === null) canHover.current = window.matchMedia("(hover: hover) and (pointer: fine)").matches;
    return canHover.current;
  }, []);

  return (
    <>
      {/* Desktop: expanding columns */}
      <div
        className="rp hidden h-[39rem] lg:grid"
        data-active={active ?? undefined}
        onPointerLeave={() => hoverOk() && setActive(null)}
        onBlur={(e) => {
          if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setActive(null);
        }}
      >
        {ROLES.map((r, i) => {
          const open = active === i;
          const dimmed = active !== null && !open;
          return (
            <article
              key={r.key}
              className="rp-panel surface-card rounded-[1.5rem]"
              data-open={open}
              onPointerEnter={() => hoverOk() && setActive(i)}
              onFocus={() => setActive(i)}
              style={{ "--tone": r.tone } as CSSProperties}
            >
              <PanelLight open={open} dimmed={dimmed} />
              <div className="absolute inset-0 flex flex-col p-7">
                <button
                  type="button"
                  aria-expanded={open}
                  aria-controls={`rp-${r.key}`}
                  onClick={() => setActive(open ? null : i)}
                  className="w-[13rem] text-left"
                >
                  <RoleIcon icon={r.icon} />
                  <h3 className="hw-display hw-h3 mt-6 text-fg">{r.title}</h3>
                  <p className="mt-2 text-[0.9375rem] leading-relaxed text-fg-muted">{r.short}</p>
                </button>
                <ul id={`rp-${r.key}`} className="rp-reveal mt-5 flex w-[17rem] flex-col gap-2" aria-hidden={!open}>
                  {r.points.map((p) => (
                    <li key={p} className="flex items-start gap-2.5 text-[0.875rem] text-fg-muted">
                      <Check className="mt-0.5 size-4 shrink-0" style={{ color: "color-mix(in srgb, var(--tone) 55%, var(--fg))" }} aria-hidden />
                      {p}
                    </li>
                  ))}
                </ul>
                <div className="mt-auto">
                  <Link
                    href={r.href}
                    tabIndex={open ? 0 : -1}
                    aria-hidden={!open}
                    className={cn(
                      "group inline-flex items-center gap-2 text-sm font-semibold whitespace-nowrap text-fg transition-opacity duration-300",
                      open ? "opacity-100" : "pointer-events-none opacity-0",
                    )}
                  >
                    <span className="inline-flex size-8 items-center justify-center rounded-full border border-line-strong transition-colors group-hover:border-transparent group-hover:bg-[var(--tone)] group-hover:text-canvas">
                      <ArrowUpRight className="size-4" aria-hidden />
                    </span>
                    {r.cta}
                  </Link>
                </div>
              </div>
              {/* Mini dashboard: peeks in the resting state, rises when the panel opens */}
              <div
                className="pointer-events-none absolute right-6 bottom-6 w-[19.5rem] transition-[transform,opacity] duration-700 ease-[var(--ease-out)]"
                style={{
                  transform: open ? "translateY(0)" : dimmed ? "translateY(64%)" : "translateY(40%)",
                  opacity: open ? 1 : dimmed ? 0 : 0.55,
                }}
                aria-hidden
              >
                {r.preview}
              </div>
            </article>
          );
        })}
      </div>

      {/* Touch / small screens: tap-to-open accordion */}
      <div className="flex flex-col gap-3 lg:hidden">
        {ROLES.map((r, i) => {
          const open = mobileOpen === i;
          return (
            <article key={r.key} className="rp-panel surface-card rounded-[1.25rem]" data-open={open} style={{ "--tone": r.tone } as CSSProperties}>
              <PanelLight open={open} dimmed={false} />
              <button
                type="button"
                aria-expanded={open}
                aria-controls={`rpm-${r.key}`}
                onClick={() => setMobileOpen(open ? null : i)}
                className="flex w-full items-start gap-4 p-5 text-left"
              >
                <RoleIcon icon={r.icon} small />
                <span className="min-w-0 flex-1">
                  <span className="hw-display hw-h3 block text-fg">{r.title}</span>
                  <span className="mt-1 block text-[0.9375rem] leading-relaxed text-fg-muted">{r.short}</span>
                </span>
                <ChevronDown className={cn("mt-1 size-5 shrink-0 text-fg-subtle transition-transform duration-300", open && "rotate-180")} aria-hidden />
              </button>
              <div id={`rpm-${r.key}`} className="rp-rows">
                <div>
                  <div className="grid gap-6 px-5 pb-6 sm:grid-cols-[1fr_19.5rem]">
                    <div>
                      <ul className="flex flex-col gap-2.5">
                        {r.points.map((p) => (
                          <li key={p} className="flex items-start gap-2.5 text-[0.875rem] text-fg-muted">
                            <Check className="mt-0.5 size-4 shrink-0" style={{ color: "color-mix(in srgb, var(--tone) 55%, var(--fg))" }} aria-hidden />
                            {p}
                          </li>
                        ))}
                      </ul>
                      <Link href={r.href} tabIndex={open ? 0 : -1} className="mt-5 inline-flex items-center gap-2 text-sm font-semibold text-fg">
                        <span className="inline-flex size-8 items-center justify-center rounded-full border border-line-strong">
                          <ArrowUpRight className="size-4" aria-hidden />
                        </span>
                        {r.cta}
                      </Link>
                    </div>
                    <div className="max-w-[19.5rem]" aria-hidden>
                      {r.preview}
                    </div>
                  </div>
                </div>
              </div>
            </article>
          );
        })}
      </div>
    </>
  );
}

function PanelLight({ open }: { open: boolean; dimmed: boolean }) {
  // A flat band of the role's tone along the top edge; it widens when the panel opens.
  return (
    <div className="pointer-events-none absolute inset-x-0 top-0 -z-10 h-1 origin-left bg-[var(--tone)] transition-transform duration-500" style={{ transform: `scaleX(${open ? 1 : 0.18})` }} aria-hidden />
  );
}

function RoleIcon({ icon: Icon, small }: { icon: typeof BriefcaseBusiness; small?: boolean }) {
  return (
    <span
      className={cn(
        "relative inline-flex shrink-0 items-center justify-center overflow-hidden rounded-2xl bg-[var(--tone)] text-canvas",
        small ? "size-11" : "size-14",
      )}
    >
      <Icon className={cn("relative", small ? "size-5" : "size-6")} aria-hidden />
    </span>
  );
}

/* ---------- Mini dashboards (sample data, decorative) ---------- */

function Frame({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="hw-frame overflow-hidden rounded-2xl">
      <div className="flex items-center gap-1.5 border-b border-line px-3 py-2">
        <span className="size-2 rounded-full bg-[color-mix(in_srgb,var(--fg)_18%,transparent)]" />
        <span className="size-2 rounded-full bg-[color-mix(in_srgb,var(--fg)_18%,transparent)]" />
        <span className="ml-2 text-[0.6875rem] font-semibold text-fg-subtle">{title}</span>
      </div>
      <div className="flex flex-col gap-2.5 bg-canvas p-3">{children}</div>
    </div>
  );
}

function HrPreview() {
  const cols = [
    ["Applied", 14, 100],
    ["Screening", 9, 64],
    ["Shortlisted", 7, 50],
    ["Interview", 6, 43],
  ] as const;
  return (
    <Frame title="HR dashboard">
      <div className="grid grid-cols-3 gap-2">
        {[
          ["Applicants", "38"],
          ["Interviews", "6"],
          ["Selected", "3"],
        ].map(([l, v]) => (
          <div key={l} className="rounded-xl border border-line bg-surface p-2">
            <p className="text-[0.625rem] text-fg-subtle">{l}</p>
            <p className="font-display text-lg leading-tight font-semibold text-fg">{v}</p>
          </div>
        ))}
      </div>
      <div className="rounded-xl border border-line bg-surface p-2.5">
        <p className="mb-2 text-[0.6875rem] font-semibold text-fg-muted">Recruitment pipeline</p>
        <div className="flex flex-col gap-1.5">
          {cols.map(([l, n, w]) => (
            <div key={l} className="flex items-center gap-2 text-[0.625rem]">
              <span className="w-16 text-fg-subtle">{l}</span>
              <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-subtle">
                <span className="block h-full rounded-full bg-brand" style={{ width: `${w}%` }} />
              </span>
              <span className="w-4 text-right font-semibold text-fg tabular-nums">{n}</span>
            </div>
          ))}
        </div>
      </div>
      <div className="flex items-center gap-2 rounded-xl border border-ai/30 bg-ai-soft p-2.5">
        <Sparkles className="size-4 text-ai-ink" />
        <span className="flex-1 text-[0.6875rem] text-fg">Sara Javed · Frontend developer</span>
        <span className="rounded-full bg-surface px-2 py-0.5 text-[0.625rem] font-bold text-ai-ink">86% match</span>
      </div>
    </Frame>
  );
}

function InterviewerPreview() {
  return (
    <Frame title="My interviews">
      <div className="rounded-xl border border-line bg-surface p-2.5">
        <p className="text-[0.625rem] font-semibold text-ai-ink">Today · 11:00</p>
        <p className="mt-0.5 text-[0.8125rem] font-semibold text-fg">Technical interview</p>
        <p className="text-[0.6875rem] text-fg-subtle">Usman Farooq · Data analyst</p>
        <div className="mt-2 flex gap-1.5">
          <span className="inline-flex items-center gap-1 rounded-lg bg-ai px-2 py-1 text-[0.625rem] font-semibold text-ai-fg">
            <Video className="size-3" /> Join meeting
          </span>
          <span className="inline-flex items-center gap-1 rounded-lg border border-line px-2 py-1 text-[0.625rem] font-semibold text-fg-muted">
            <FileText className="size-3" /> CV
          </span>
        </div>
      </div>
      <div className="rounded-xl border border-line bg-surface p-2.5">
        <p className="mb-2 text-[0.6875rem] font-semibold text-fg-muted">Your feedback</p>
        {[
          ["Technical skills", 4],
          ["Communication", 5],
          ["Problem-solving", 4],
        ].map(([l, n]) => (
          <div key={l as string} className="mb-1 flex items-center justify-between text-[0.625rem]">
            <span className="text-fg-subtle">{l}</span>
            <span className="flex gap-0.5">
              {[1, 2, 3, 4, 5].map((d) => (
                <span key={d} className={cn("size-2 rounded-full", d <= (n as number) ? "bg-ai" : "bg-subtle")} />
              ))}
            </span>
          </div>
        ))}
        <div className="mt-2 grid grid-cols-4 gap-1">
          {["Strong Hire", "Hire", "Maybe", "No Hire"].map((r) => (
            <span key={r} className={cn("rounded-md border px-1 py-1 text-center text-[0.5625rem] font-semibold", r === "Hire" ? "border-ai/50 bg-ai-soft text-ai-ink" : "border-line text-fg-subtle")}>
              {r}
            </span>
          ))}
        </div>
      </div>
      <p className="flex items-center gap-1.5 text-[0.625rem] text-fg-subtle">
        <CalendarClock className="size-3" /> 2 interviews awaiting your feedback
      </p>
    </Frame>
  );
}

function CandidatePreview() {
  const steps = ["Applied", "Review", "Shortlisted", "Interview"];
  return (
    <Frame title="Careers">
      <div className="flex items-center gap-2 rounded-xl border border-line bg-surface px-2.5 py-2 text-[0.6875rem] text-fg-subtle">
        <Search className="size-3.5" /> Search open roles
      </div>
      {[
        ["Frontend developer", "Engineering · Remote"],
        ["Data analyst", "Data & Analytics · Lahore"],
      ].map(([t, m]) => (
        <div key={t} className="flex items-center gap-2 rounded-xl border border-line bg-surface p-2.5">
          <span className="min-w-0 flex-1">
            <span className="block text-[0.75rem] font-semibold text-fg">{t}</span>
            <span className="flex items-center gap-1 text-[0.625rem] text-fg-subtle">
              <MapPin className="size-3" /> {m}
            </span>
          </span>
          <span className="rounded-lg bg-brand px-2 py-1 text-[0.625rem] font-semibold text-brand-fg">Apply</span>
        </div>
      ))}
      <div className="rounded-xl border border-line bg-surface p-2.5">
        <p className="mb-2 text-[0.6875rem] font-semibold text-fg-muted">Your application</p>
        <div className="flex items-center">
          {steps.map((s, i) => (
            <div key={s} className="flex flex-1 flex-col items-center gap-1">
              <span className={cn("inline-flex size-4 items-center justify-center rounded-full", i < 3 ? "bg-brand text-brand-fg" : "border border-line-strong")}>
                {i < 3 && <Check className="size-2.5" strokeWidth={3} />}
              </span>
              <span className="text-[0.5625rem] text-fg-subtle">{s}</span>
            </div>
          ))}
        </div>
      </div>
    </Frame>
  );
}
