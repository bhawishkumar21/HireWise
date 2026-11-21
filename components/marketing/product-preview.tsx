import { CalendarCheck, Check, EyeOff, Sparkles, X } from "lucide-react";
import { Avatar } from "@/components/ui/avatar";
import { AiBadge, Badge } from "@/components/ui/badge";
import { ScoreRing } from "@/components/ui/score-ring";

const SKILLS = [
  { name: "React", ok: true },
  { name: "TypeScript", ok: true },
  { name: "PostgreSQL", ok: true },
  { name: "GraphQL", ok: true },
  { name: "Docker", ok: false },
];

const STAGES = [
  { label: "Applied", value: 100, color: "var(--series-1)" },
  { label: "Screened", value: 64, color: "var(--series-3)" },
  { label: "Interview", value: 22, color: "var(--series-7)" },
  { label: "Offer", value: 8, color: "var(--series-4)" },
];

/**
 * Static illustration for the landing hero, composed from real UI components
 * so it always matches the product. Purely decorative.
 */
export function ProductPreview() {
  return (
    <div className="relative mx-auto w-full max-w-[30rem] sm:mb-32" aria-hidden>
      {/* Main candidate card */}
      <div className="relative rounded-2xl border border-line bg-surface p-5 shadow-lg sm:p-6">
        <div className="flex items-center justify-between gap-3">
          <div>
            <p className="text-[0.6875rem] font-semibold tracking-wide text-fg-subtle uppercase">Engineering</p>
            <p className="text-sm font-bold text-fg">Senior Frontend Engineer</p>
          </div>
          <AiBadge>AI screened</AiBadge>
        </div>

        <div className="mt-5 flex items-center gap-4 rounded-xl border border-line bg-subtle/50 p-4">
          <Avatar size="lg" />
          <div className="min-w-0 flex-1">
            <p className="font-mono text-sm font-semibold tracking-wide text-fg">CAND-7F3A21C4</p>
            <p className="text-xs text-fg-muted">6 yrs experience · Lahore</p>
            <div className="mt-2">
              <Badge tone="info" dot="var(--series-1)">
                Pending HR
              </Badge>
            </div>
          </div>
          <ScoreRing value={86} size={68} />
        </div>

        <div className="mt-5">
          <p className="mb-2 text-xs font-semibold text-fg-muted">Skill match</p>
          <ul className="flex flex-wrap gap-1.5">
            {SKILLS.map((s) => (
              <li
                key={s.name}
                className={
                  s.ok
                    ? "inline-flex items-center gap-1 rounded-full border border-line bg-surface px-2.5 py-1 text-xs font-medium text-fg-muted"
                    : "inline-flex items-center gap-1 rounded-full border border-dashed border-danger/50 px-2.5 py-1 text-xs font-medium text-danger-ink"
                }
              >
                {s.ok ? <Check className="size-3 text-success" strokeWidth={3} /> : <X className="size-3" strokeWidth={3} />}
                {s.name}
              </li>
            ))}
          </ul>
        </div>

        <div className="mt-5 rounded-xl border border-ai/20 bg-ai-soft/60 p-3.5">
          <p className="flex items-center gap-1.5 text-xs font-semibold text-ai-ink">
            <Sparkles className="size-3.5" /> Summary
          </p>
          <p className="mt-1 text-xs leading-relaxed text-fg-muted">
            Strong component-architecture background; shipped two design systems. No container experience listed.
          </p>
        </div>

        <div className="mt-5 flex gap-2">
          <span className="inline-flex h-9 flex-1 items-center justify-center rounded-lg border border-line-strong text-xs font-semibold text-fg-muted">
            Reject
          </span>
          <span className="inline-flex h-9 flex-[2] items-center justify-center gap-1.5 rounded-lg bg-brand text-xs font-semibold text-brand-fg">
            <CalendarCheck className="size-3.5" /> Approve &amp; schedule
          </span>
        </div>
      </div>

      {/* Floating: blind screening chip */}
      <div className="absolute -top-4 -right-2 flex items-center gap-2 rounded-full border border-line bg-surface-raised py-1.5 pr-3.5 pl-2 text-xs font-semibold text-fg shadow-md sm:-right-8">
        <span className="inline-flex size-6 items-center justify-center rounded-full bg-brand-soft text-brand-ink">
          <EyeOff className="size-3.5" />
        </span>
        Blind screening on
      </div>

      {/* Floating: pipeline funnel */}
      <div className="absolute -bottom-36 -left-2 hidden w-56 rounded-2xl border border-line bg-surface-raised p-4 shadow-md sm:block sm:-left-10">
        <p className="mb-3 text-xs font-semibold text-fg">Pipeline · this week</p>
        <ul className="flex flex-col gap-2">
          {STAGES.map((s) => (
            <li key={s.label} className="flex items-center gap-2 text-[0.6875rem]">
              <span className="w-14 shrink-0 text-fg-muted">{s.label}</span>
              <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-subtle">
                <span className="block h-full rounded-full" style={{ width: `${s.value}%`, background: s.color }} />
              </span>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
