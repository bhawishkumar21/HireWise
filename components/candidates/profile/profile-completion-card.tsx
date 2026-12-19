import { ArrowRight, Check } from "lucide-react";
import Link from "next/link";
import { Card } from "@/components/ui/card";
import { HudGauge } from "@/components/ui/hud-gauge";
import { cn } from "@/lib/cn";
import { profileCompletion } from "@/lib/candidates/completion";
import type { CandidateProfile } from "@/lib/candidates/types";

interface ProfileCompletionCardProps {
  profile: CandidateProfile;
  /** Base path for "fix it" links: "/portal/profile" or "/hr/candidates/:id". */
  profileHref: string;
  /** Where the resume item links to. */
  resumeHref: string;
  compact?: boolean;
}

/*
 * Profile completeness, from lib/candidates/completion.ts (9 real items:
 * photo, headline, phone + location, About ≥ 50 chars, education, experience,
 * ≥ 3 skills, a project, a resume). The HUD gauge shows one ring segment per
 * item and sweeps from its previous value when the page refreshes after a
 * save or an upload. The gauge sits on a small night stage (data-theme="dark"
 * scoped to that box) so its neon reads the same in light and dark themes.
 */
export function ProfileCompletionCard({ profile, profileHref, resumeHref, compact = false }: ProfileCompletionCardProps) {
  const { percent, items } = profileCompletion(profile);
  const todo = items.filter((i) => !i.done);
  const doneCount = items.length - todo.length;
  const next = todo[0];
  const hrefFor = (anchor: string) => (anchor === "resume" ? resumeHref : `${profileHref}${anchor}`);

  return (
    <Card as="section" aria-labelledby="completion-title" className="overflow-hidden">
      <div className={cn("flex gap-5 p-3 sm:gap-6", compact ? "flex-col items-stretch text-center" : "flex-col sm:flex-row sm:items-center")}>
        <div
          data-theme="dark"
          className="relative flex shrink-0 items-center justify-center overflow-hidden rounded-[1.25rem] bg-canvas p-4 text-fg sm:p-5"
          style={{ backgroundImage: "radial-gradient(70% 60% at 50% 45%, rgba(113,55,232,0.32), transparent 70%), radial-gradient(50% 40% at 85% 90%, rgba(224,92,177,0.2), transparent 70%)" }}
        >
          <HudGauge value={percent} segments={items.map((i) => i.done)} size={compact ? 176 : 188} caption={`${doneCount} of ${items.length} done`} />
        </div>
        <div className={cn("min-w-0 flex-1", compact ? "px-3 pb-1" : "px-3 pb-3 sm:px-0 sm:pr-4 sm:pb-0")}>
          <h2 id="completion-title" className="font-display text-lg font-bold tracking-[-0.02em] text-fg">
            Profile completion
          </h2>
          <p className="mt-0.5 text-sm text-fg-muted">
            {percent === 100 ? "Everything recruiters look for is filled in." : `${doneCount} of ${items.length} done. ${todo.length} step${todo.length === 1 ? "" : "s"} left.`}
          </p>
          {next && (
            <Link
              href={hrefFor(next.anchor)}
              className="group mt-4 inline-flex items-center gap-2 rounded-full bg-brand-soft py-1.5 pr-3 pl-3.5 text-sm font-semibold text-brand-ink transition-colors hover:bg-brand hover:text-brand-fg"
            >
              Next: {next.label}
              <ArrowRight className="size-4 transition-transform duration-200 group-hover:translate-x-0.5" aria-hidden />
            </Link>
          )}
        </div>
      </div>
      {!compact && (
        <ul className="grid gap-px border-t border-line bg-line sm:grid-cols-3" aria-label="Completion checklist">
          {items.map((i) => (
            <li key={i.key} className="bg-surface">
              {i.done ? (
                <span className="flex items-center gap-2.5 px-5 py-3 text-[0.8125rem] text-fg-subtle">
                  <span className="inline-flex size-5 shrink-0 items-center justify-center rounded-full bg-success-soft text-success-ink">
                    <Check className="size-3" strokeWidth={3} aria-hidden />
                  </span>
                  <span className="truncate">{i.label}</span>
                  <span className="sr-only">(done)</span>
                </span>
              ) : (
                <Link href={hrefFor(i.anchor)} className="group flex items-center gap-2.5 px-5 py-3 text-[0.8125rem] font-semibold text-fg transition-colors hover:bg-subtle">
                  <span className="inline-flex size-5 shrink-0 rounded-full border-2 border-dashed border-line-strong transition-colors group-hover:border-brand" aria-hidden />
                  <span className="truncate">{i.label}</span>
                  <span className="sr-only">(to do)</span>
                </Link>
              )}
            </li>
          ))}
        </ul>
      )}
      {compact && todo.length > 1 && (
        <ul className="flex flex-col border-t border-line py-1.5 text-left" aria-label="Remaining steps">
          {todo.slice(1, 5).map((i) => (
            <li key={i.key}>
              <Link href={hrefFor(i.anchor)} className="group flex items-center gap-2.5 px-5 py-2 text-[0.8125rem] font-medium text-fg-muted transition-colors hover:bg-subtle hover:text-fg">
                <span className="inline-flex size-4 shrink-0 rounded-full border-2 border-dashed border-line-strong group-hover:border-brand" aria-hidden />
                <span className="truncate">{i.label}</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}
