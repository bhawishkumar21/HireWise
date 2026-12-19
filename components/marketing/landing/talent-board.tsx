import { Building2, Check, MapPin, Star, Video } from "lucide-react";
import type { ReactNode } from "react";

/*
 * "Talent board": a pinned-board collage in the language of a social feed
 * (profile posts, a job post, a quote, a weekly chart), translated to what
 * HireWise actually does — candidate profiles, published jobs, AI matches,
 * interviewer feedback and application reports. Sample data, illustrative.
 *
 * The three columns drift at slightly different speeds while the section
 * scrolls (landing-motion.tsx, scrubbed transform). Reduced motion: static.
 */

function Card({ className = "", children }: { className?: string; children: ReactNode }) {
  return <div className={`rounded-[1.5rem] border border-line bg-surface p-5 ${className}`}>{children}</div>;
}

function Person({ initials, tone, name, role }: { initials: string; tone: string; name: string; role: string }) {
  return (
    <div className="flex items-center gap-3">
      <span className="inline-flex size-11 shrink-0 items-center justify-center rounded-2xl font-display text-[1.1875rem] font-bold text-canvas" style={{ background: tone }}>
        {initials}
      </span>
      <span className="min-w-0">
        <span className="block truncate text-sm font-semibold text-fg">{name}</span>
        <span className="block truncate text-xs text-fg-muted">{role}</span>
      </span>
    </div>
  );
}

const WEEK = [14, 22, 17, 31, 26, 9, 7];

export function TalentBoard() {
  return (
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3" aria-hidden>
      {/* Column 1 */}
      <div data-hw="board-col" data-speed="-6" className="flex flex-col gap-4">
        <Card>
          <Person initials="SM" tone="var(--tone-2)" name="Sofia Mendes" role="Product designer" />
          <p className="mt-4 text-[0.9375rem] leading-relaxed text-fg">Design systems, research-led UI, five years in fintech.</p>
          <p className="mt-3 flex items-center gap-1.5 text-xs text-fg-subtle">
            <MapPin className="size-3.5" /> Karachi · open to hybrid
          </p>
          <ul className="mt-4 flex flex-wrap gap-1.5 text-[0.6875rem] font-semibold text-fg-muted">
            {["Figma", "Prototyping", "User research", "Accessibility"].map((s) => (
              <li key={s} className="rounded-full border border-line px-2.5 py-1">
                {s}
              </li>
            ))}
          </ul>
        </Card>
        <div className="neon-panel rounded-[1.5rem] p-6">
          <p className="text-sm font-semibold text-white/75">Now hiring</p>
          <p className="mt-2 font-display text-[2rem] leading-[0.95] font-bold tracking-[-0.04em]">Senior product designer</p>
          <p className="mt-3 text-sm text-white/80">Remote · Full time · Design</p>
          <div className="mt-6 flex items-end justify-between border-t border-white/20 pt-4">
            <span>
              <span className="block font-display text-3xl font-bold tabular-nums">38</span>
              <span className="text-xs text-white/75">applicants this week</span>
            </span>
            <span className="rounded-full bg-white px-3 py-1.5 text-xs font-semibold text-[#3a138f]">On your careers page</span>
          </div>
        </div>
      </div>

      {/* Column 2 */}
      <div data-hw="board-col" data-speed="8" className="flex flex-col gap-4 lg:pt-16">
        <Card>
          <div className="flex items-start justify-between gap-3">
            <Person initials="BK" tone="var(--tone-3)" name="Bilal Khan" role="Backend engineer" />
            <span className="rounded-full bg-success-soft px-2.5 py-1 text-[0.6875rem] font-semibold text-success-ink">Shortlisted</span>
          </div>
          <div className="mt-5 grid grid-cols-[auto_1fr] items-center gap-4">
            <span className="font-display text-5xl leading-none font-bold tracking-[-0.05em] text-ai-ink tabular-nums">91</span>
            <span className="text-xs leading-relaxed text-fg-muted">
              AI match for <span className="font-semibold text-fg">Platform engineer</span>. 6 of 6 required skills present, with the evidence quoted.
            </span>
          </div>
        </Card>
        <Card className="bg-subtle">
          <div className="flex gap-0.5 text-tone-3">
            {[0, 1, 2, 3].map((i) => (
              <Star key={i} className="size-4 fill-current" />
            ))}
            <Star className="size-4" />
          </div>
          <p className="mt-3 font-display text-xl leading-snug font-semibold tracking-[-0.02em] text-fg">“Breaks problems down clearly and explains trade-offs. Would hire.”</p>
          <p className="mt-4 text-xs text-fg-muted">Technical round feedback · Sana Iqbal, interviewer</p>
        </Card>
      </div>

      {/* Column 3 */}
      <div data-hw="board-col" data-speed="-3" className="flex flex-col gap-4 sm:col-span-2 lg:col-span-1 lg:pt-6">
        <Card>
          <p className="flex items-baseline justify-between text-sm font-semibold text-fg">
            Applications <span className="font-display text-3xl font-bold tracking-[-0.04em] tabular-nums">126</span>
          </p>
          <p className="text-xs text-fg-subtle">This week, all published jobs</p>
          <ol className="mt-5 flex h-24 items-end gap-2">
            {WEEK.map((v, i) => (
              <li key={i} className="flex flex-1 flex-col items-center gap-1.5">
                <span className="w-full rounded-md" style={{ height: `${(v / 31) * 76}px`, background: i === 3 ? "var(--tone-2)" : "color-mix(in srgb, var(--tone-2) 25%, var(--subtle))" }} />
                <span className="text-[0.625rem] font-semibold text-fg-subtle">{"MTWTFSS"[i]}</span>
              </li>
            ))}
          </ol>
        </Card>
        <Card>
          <div className="flex gap-4">
            <span className="flex w-16 shrink-0 flex-col items-center justify-center rounded-2xl bg-warning-soft py-2.5 text-warning-ink">
              <span className="text-[0.6875rem] font-semibold">Thu</span>
              <span className="font-display text-3xl leading-none font-bold">14</span>
            </span>
            <span className="min-w-0">
              <span className="block text-sm font-semibold text-fg">Interview booked</span>
              <span className="mt-1 flex items-center gap-1.5 text-xs text-fg-muted">
                <Video className="size-3.5" /> 10:30 · Technical round
              </span>
              <span className="mt-1 flex items-center gap-1.5 text-xs text-fg-muted">
                <Building2 className="size-3.5" /> Bilal Khan with 2 interviewers
              </span>
            </span>
          </div>
          <p className="mt-4 flex items-center gap-2 border-t border-line pt-3 text-xs text-fg-muted">
            <Check className="size-3.5 text-success" strokeWidth={3} /> Candidate and interviewers emailed
          </p>
        </Card>
      </div>
    </div>
  );
}
