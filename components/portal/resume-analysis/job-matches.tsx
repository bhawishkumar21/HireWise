import { ArrowRight, BriefcaseBusiness, Building2, GraduationCap, MapPin, SearchX, Sparkles } from "lucide-react";
import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { ButtonLink } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Disclosure, DisclosureGroup } from "@/components/ui/disclosure";
import { EmptyState } from "@/components/ui/empty-state";
import { ScoreRing } from "@/components/ui/score-ring";
import { cn } from "@/lib/cn";
import { STATUS_META } from "@/lib/format";
import { WORKPLACE_LABEL } from "@/lib/labels";
import { MATCH_LABEL, type JobMatch } from "@/lib/ai/resume-analysis-schemas";
import type { CriterionKey } from "@/lib/ai/scoring";
import type { ApplicationStatus, WorkplaceType } from "@/lib/types";

const ORDER: CriterionKey[] = ["technical", "experience", "education", "projects"];
const BAND_TONE = { strong_match: "brand", potential_match: "ai", low_match: "neutral" } as const;

/** How the percentage is calculated — shown once above the list. */
export function MatchMethod() {
  return (
    <DisclosureGroup>
      <Disclosure title="How the match percentage is calculated">
        <div className="flex flex-col gap-2 text-sm text-fg-muted">
          <p>
            The AI only gathers evidence from your resume for each job: whether each listed skill is <strong className="text-fg">present</strong>,{" "}
            <strong className="text-fg">related</strong> or <strong className="text-fg">not evident</strong>, how relevant your experience is, and how your education compares. The
            percentage is then calculated with fixed rules — the same ones used across HireWise:
          </p>
          <ul className="list-disc pl-5">
            <li>Skills: present counts 1, related 0.5, not evident 0. Required skills weigh 75%, optional 25%.</li>
            <li>Experience: relevant years against the job&apos;s minimum (60%) and relevance of your roles (40%). Exceeding the range is never penalised.</li>
            <li>Education: requirement met 100, partly 60, not met 20. Jobs without an education requirement skip this.</li>
            <li>Projects: relevance of your best projects to the role.</li>
          </ul>
          <p>
            Each part is weighted as set on the job by the hiring team. Anything your resume doesn&apos;t mention is <strong className="text-fg">left out of the calculation</strong>{" "}
            instead of counting as zero — so a missing detail is never treated as proof you lack a skill. These matches are guidance for you; they never reject or rank an
            application, and a recruiter reviews every application.
          </p>
        </div>
      </Disclosure>
    </DisclosureGroup>
  );
}

export function JobMatches({
  matches,
  applied,
  jobsCompared,
  jobsAvailable,
}: {
  matches: JobMatch[];
  applied: Map<string, { status: ApplicationStatus }>;
  jobsCompared: number;
  jobsAvailable: number;
}) {
  if (jobsAvailable === 0) {
    return (
      <Card>
        <EmptyState
          icon={<SearchX />}
          title="No open roles right now"
          description="There are no published jobs to compare your resume with at the moment. Your quality report and suggestions above still apply — improve your resume now, then refresh your matches when new roles open."
          action={<ButtonLink href="/portal/jobs" size="sm" variant="secondary">Browse jobs</ButtonLink>}
          className="py-10"
        />
      </Card>
    );
  }
  const good = matches.filter((m) => m.recommendation !== "low_match");
  const rest = matches.filter((m) => m.recommendation === "low_match");
  return (
    <div className="flex flex-col gap-4">
      <p className="text-sm text-fg-muted">
        Compared with {jobsCompared === jobsAvailable ? `all ${jobsAvailable}` : `the ${jobsCompared} most relevant of ${jobsAvailable}`} open role{jobsAvailable === 1 ? "" : "s"}.
        {good.length === 0 && " None is a close fit yet — the closest roles are below with the skills that would strengthen your application."}
      </p>
      {good.length === 0 && matches.length === 0 && (
        <Card>
          <EmptyState icon={<SearchX />} title="No matches could be calculated" description="Your resume didn't contain enough comparable detail for the open roles. Add your skills, experience and projects to your resume, then analyse it again." className="py-10" />
        </Card>
      )}
      <ul className="flex flex-col gap-4">
        {[...good, ...rest].map((m, i) => (
          <li key={m.job_id}>
            <MatchCard m={m} applied={applied.get(m.job_id)?.status ?? null} index={i} />
          </li>
        ))}
      </ul>
    </div>
  );
}

function MatchCard({ m, applied, index }: { m: JobMatch; applied: ApplicationStatus | null; index: number }) {
  const matched = m.skills.filter((s) => s.status === "present");
  const related = m.skills.filter((s) => s.status === "related");
  const develop = m.skills.filter((s) => s.status === "absent");
  return (
    <Card as="article" aria-labelledby={`match-${m.job_id}`} className="animate-fade overflow-hidden" style={{ animationDelay: `${Math.min(index, 6) * 60}ms` }}>
      <div className="flex flex-col gap-5 p-5 sm:flex-row sm:p-6">
        <div className="flex shrink-0 flex-row items-center gap-4 sm:w-32 sm:flex-col sm:items-center">
          <ScoreRing value={m.overall} size={96} stroke={9} label="match" tone={m.recommendation === "strong_match" ? "brand" : "ai"} />
          <Badge tone={BAND_TONE[m.recommendation]} size="md">
            {MATCH_LABEL[m.recommendation]}
          </Badge>
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-start gap-x-3 gap-y-1">
            <h3 id={`match-${m.job_id}`} className="font-display text-xl font-bold tracking-[-0.02em] text-fg">
              {m.title}
            </h3>
            {applied && (
              <Badge tone="brand" dot={STATUS_META[applied].color}>
                Applied · {STATUS_META[applied].candidateLabel}
              </Badge>
            )}
          </div>
          <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-fg-subtle">
            <span className="inline-flex items-center gap-1">
              <Building2 className="size-3.5" aria-hidden /> {m.company}
              {m.department && ` · ${m.department}`}
            </span>
            {m.location && (
              <span className="inline-flex items-center gap-1">
                <MapPin className="size-3.5" aria-hidden /> {m.location}
              </span>
            )}
            <span className="inline-flex items-center gap-1">
              <BriefcaseBusiness className="size-3.5" aria-hidden /> {m.employment_type} · {WORKPLACE_LABEL[m.workplace_type as WorkplaceType] ?? m.workplace_type}
            </span>
          </p>
          {m.summary && <p className="mt-3 line-clamp-2 text-sm text-fg-muted">{m.summary}</p>}

          {m.fit_summary && (
            <p className="mt-3 flex gap-2 rounded-xl bg-ai-soft/60 px-3 py-2 text-sm text-fg">
              <Sparkles className="mt-0.5 size-4 shrink-0 text-ai-ink" aria-hidden />
              {m.fit_summary}
            </p>
          )}

          <div className="mt-4 grid gap-4 md:grid-cols-2">
            <SkillGroup title="Matching skills" tone="brand" items={[...matched.map((s) => ({ name: s.skill, hint: s.evidence, required: s.required })), ...related.map((s) => ({ name: s.skill, hint: s.evidence ? `Related: ${s.evidence}` : "Related skill shown", required: s.required, related: true }))]} empty="No listed skill was evident in your resume." />
            <SkillGroup title="Skills to develop or make visible" tone="pink" items={develop.map((s) => ({ name: s.skill, hint: "Not evident in your resume", required: s.required }))} empty="Every listed skill is evident in your resume." />
          </div>

          <dl className="mt-4 grid gap-3 text-sm md:grid-cols-2">
            <div className="rounded-xl border border-line p-3">
              <dt className="flex items-center gap-1.5 text-xs font-semibold text-fg-subtle">
                <BriefcaseBusiness className="size-3.5" aria-hidden /> Experience
              </dt>
              <dd className="mt-1 text-fg">{m.experience_summary || "Not enough information to compare."}</dd>
            </div>
            <div className="rounded-xl border border-line p-3">
              <dt className="flex items-center gap-1.5 text-xs font-semibold text-fg-subtle">
                <GraduationCap className="size-3.5" aria-hidden /> Education
              </dt>
              <dd className="mt-1 text-fg">
                {m.education_requirement_met === "not_required" ? "This role lists no education requirement." : m.education_summary || "Not enough information to compare."}
              </dd>
            </div>
          </dl>

          <div className="mt-4">
            <DisclosureGroup>
              <Disclosure title="Why this percentage" meta={`${m.coverage}% of criteria assessable`}>
                <ul className="flex flex-col gap-2.5">
                  {ORDER.map((k) => {
                    const c = m.criteria[k];
                    return (
                      <li key={k} className="text-sm">
                        <div className="flex items-baseline gap-2">
                          <span className="font-medium text-fg">{c.label}</span>
                          <span className="text-xs text-fg-subtle">weight {c.weight}%</span>
                          <span className="ml-auto text-xs font-semibold text-fg tabular-nums">
                            {c.score === null ? (c.status === "not_applicable" ? "not applicable" : "left out — not in resume") : `${c.score}${c.contribution !== null ? ` → +${c.contribution} pts` : ""}`}
                          </span>
                        </div>
                        <p className="text-xs text-fg-muted">{c.explanation}</p>
                      </li>
                    );
                  })}
                  <li className="border-t border-line pt-2 text-xs text-fg-muted">{m.recommendation_reason}</li>
                </ul>
              </Disclosure>
            </DisclosureGroup>
          </div>

          <div className="mt-4 flex flex-wrap items-center gap-3">
            <Link
              href={`/portal/jobs/${m.job_id}`}
              className="group inline-flex h-10 items-center gap-2 rounded-full bg-[linear-gradient(135deg,var(--brand),color-mix(in_srgb,var(--brand)_62%,var(--ai)))] px-4 text-sm font-semibold text-brand-fg shadow-[var(--glow-brand)] transition-[filter,transform] duration-150 hover:brightness-110 active:scale-[0.97]"
            >
              {applied ? "View job" : "View job & apply"}
              <ArrowRight className="size-4 transition-transform duration-200 group-hover:translate-x-0.5" aria-hidden />
            </Link>
            {applied && (
              <Link href="/portal/applications" className="text-sm font-semibold text-brand-ink hover:underline">
                Track application
              </Link>
            )}
          </div>
        </div>
      </div>
    </Card>
  );
}

function SkillGroup({ title, tone, items, empty }: { title: string; tone: "brand" | "pink"; items: { name: string; hint: string | null; required: boolean; related?: boolean }[]; empty: string }) {
  return (
    <div>
      <h4 className="mb-2 text-xs font-semibold tracking-wider text-fg-subtle uppercase">
        {title} <span className="font-medium tracking-normal normal-case">· {items.length}</span>
      </h4>
      {items.length === 0 ? (
        <p className="text-xs text-fg-subtle">{empty}</p>
      ) : (
        <ul className="flex flex-wrap gap-1.5">
          {items.map((s) => (
            <li
              key={s.name}
              title={s.hint ?? undefined}
              className={cn(
                "inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-semibold",
                tone === "pink" ? "border-pink/25 bg-pink-soft text-pink-ink" : s.related ? "border-ai/25 bg-ai-soft text-ai-ink" : "border-brand/25 bg-brand-soft text-brand-ink",
              )}
            >
              {s.name}
              {s.related && <span className="font-medium opacity-80">· related</span>}
              {s.required && <span className="sr-only">(required)</span>}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
