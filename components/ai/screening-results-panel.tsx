import { BadgeCheck, Briefcase, FileText, FolderGit2, GraduationCap, SearchCheck, ShieldQuestion, TriangleAlert } from "lucide-react";
import type { ReactNode } from "react";
import { Alert } from "@/components/ui/alert";
import { Card, CardHeader } from "@/components/ui/card";
import { LocalTime } from "@/components/ui/local-time";
import type { ScreeningRecord } from "@/lib/ai/queries";
import { RULES } from "@/lib/ai/scoring";
import { AiAdvisoryNote, RecommendationBadge, ScreeningStatusBadge } from "./ai-badges";
import { MatchScoreIndicator } from "./match-score";
import { ScoreBreakdown } from "./score-breakdown";
import { SkillMatchList } from "./skill-lists";

/** Full, explainable view of one screening record. */
export function ScreeningResultsPanel({ s }: { s: ScreeningRecord }) {
  const header = (
    <Card as="section" aria-label="Screening summary" className="overflow-hidden">
      <div className="flex flex-col gap-6 p-5 sm:p-6 md:flex-row md:items-center">
        {s.status === "completed" && s.overall_match_score !== null ? (
          <MatchScoreIndicator score={s.overall_match_score} coverage={s.evidence_coverage} />
        ) : null}
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <ScreeningStatusBadge status={s.status} />
            {s.recommendation && <RecommendationBadge value={s.recommendation} size="md" />}
            {s.analysis?.meets_pass_threshold !== undefined && s.status === "completed" && (
              <span className="text-xs text-fg-subtle">
                {s.analysis.meets_pass_threshold ? "Meets" : "Below"} the job&rsquo;s {s.job_configuration_snapshot.min_passing_score}% pass threshold
              </span>
            )}
          </div>
          <h2 className="mt-2 text-xl font-bold tracking-tight text-fg">
            {s.candidate_name} <span className="font-normal text-fg-subtle">for</span> {s.job_title}
          </h2>
          <p className="mt-1 flex flex-wrap gap-x-3 text-xs text-fg-subtle">
            <span>
              Screened <LocalTime iso={s.created_at} />
            </span>
            <span className="inline-flex items-center gap-1">
              <FileText className="size-3" aria-hidden /> {s.resume_file_name ?? "resume"}
            </span>
            <span>
              {s.model_name} · {s.screening_version}
            </span>
          </p>
          {s.recommendation_reason && (
            <p className="mt-3 rounded-lg border border-line bg-subtle/60 px-3 py-2 text-sm text-fg-muted">
              <span className="font-semibold text-fg">Why: </span>
              {s.recommendation_reason}
            </p>
          )}
        </div>
      </div>
      <div className="border-t border-line px-5 py-3 sm:px-6">
        <AiAdvisoryNote />
      </div>
    </Card>
  );

  if (s.status === "failed") {
    return (
      <div className="flex flex-col gap-6">
        {header}
        <Alert tone="danger" title="This screening failed">
          {s.error_message ?? "The screening could not be completed."} Run a new screening to try again — this attempt stays in the history.
        </Alert>
      </div>
    );
  }
  if (s.status !== "completed" || !s.analysis) {
    return (
      <div className="flex flex-col gap-6">
        {header}
        <Alert tone="info" title="Screening in progress">Refresh in a moment to see the result.</Alert>
      </div>
    );
  }

  const a = s.analysis;
  return (
    <div className="flex flex-col gap-6">
      {header}
      {a.evidence_source === "unreviewed" && (
        <Alert tone="warning" title="Based on unreviewed AI extraction">
          The resume extraction used here hasn&rsquo;t been reviewed by HR yet. Review it from the candidate&rsquo;s profile for the most reliable evidence.
        </Alert>
      )}

      <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <ScoreBreakdown criteria={a.criteria} />
        <SkillMatchList skills={a.skills} />
      </div>

      <div className="grid items-start gap-6 lg:grid-cols-2">
        <InfoCard icon={<BadgeCheck />} title="Candidate strengths">
          <Bullets items={a.strengths} empty="No specific strengths were identified." />
        </InfoCard>
        <InfoCard icon={<ShieldQuestion />} title="Areas requiring further verification">
          <Bullets items={a.verification_points} empty="Nothing flagged." />
        </InfoCard>
        <InfoCard icon={<Briefcase />} title="Relevant experience">
          <p className="text-sm text-fg-muted">{a.experience.summary || "—"}</p>
          <p className="mt-2 text-xs text-fg-subtle">
            Relevant years: {a.experience.relevant_years ?? "not determinable"} · relevance: {a.experience.relevance} · required: {s.job_configuration_snapshot.minimum_experience}
            {s.job_configuration_snapshot.maximum_experience !== null ? `–${s.job_configuration_snapshot.maximum_experience}` : "+"} yrs
          </p>
          {a.experience.relevant_roles.length > 0 && (
            <ul className="mt-3 flex flex-col gap-2">
              {a.experience.relevant_roles.map((r, i) => (
                <li key={i} className="rounded-lg border border-line px-3 py-2 text-sm">
                  <p className="font-semibold text-fg">
                    {r.title}
                    {r.company && <span className="font-normal text-fg-muted"> · {r.company}</span>}
                  </p>
                  <p className="text-xs text-fg-muted">{r.reason}</p>
                </li>
              ))}
            </ul>
          )}
        </InfoCard>
        <InfoCard icon={<GraduationCap />} title="Education analysis">
          <p className="text-sm text-fg-muted">{a.education.summary || "—"}</p>
          <dl className="mt-2 grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-xs">
            <dt className="text-fg-subtle">Required</dt>
            <dd className="text-fg">{s.job_configuration_snapshot.education_requirements || "No requirement"}</dd>
            <dt className="text-fg-subtle">Candidate</dt>
            <dd className="text-fg">{a.education.candidate_education ?? "Not stated"}</dd>
            <dt className="text-fg-subtle">Satisfied</dt>
            <dd className="text-fg capitalize">{a.education.requirement_met.replace("_", " ")}</dd>
          </dl>
        </InfoCard>
        <InfoCard icon={<FolderGit2 />} title="Project relevance" wide>
          <p className="text-sm text-fg-muted">{a.projects.summary || "—"}</p>
          {a.projects.items.length > 0 && (
            <ul className="mt-3 grid gap-2 md:grid-cols-2">
              {a.projects.items.map((p, i) => (
                <li key={i} className="rounded-lg border border-line px-3 py-2 text-sm">
                  <p className="flex items-center justify-between gap-2 font-semibold text-fg">
                    {p.name}
                    <span className="text-xs font-medium text-fg-subtle capitalize">{p.relevance} relevance</span>
                  </p>
                  <p className="text-xs text-fg-muted">{p.reason}</p>
                  {p.technologies.length > 0 && <p className="mt-1 text-xs text-fg-subtle">{p.technologies.join(" · ")}</p>}
                </li>
              ))}
            </ul>
          )}
        </InfoCard>
      </div>

      <Card as="section" aria-label="How this result was produced">
        <CardHeader title="How this result was produced" description="Scores are computed by HireWise from the AI's evidence — not by the AI." />
        <div className="grid gap-4 px-5 pt-4 pb-5 text-sm text-fg-muted sm:px-6 md:grid-cols-2">
          <p>
            <SearchCheck className="mr-1 inline size-4 text-ai-ink" aria-hidden />
            The AI compared the candidate&rsquo;s professional information (no name, contact details or photo) with the job and returned evidence per skill and criterion. Each criterion is scored with fixed rules and combined using the job&rsquo;s weights. Criteria without evidence are excluded rather than scored as zero, and reduce the coverage.
          </p>
          <p>
            <TriangleAlert className="mr-1 inline size-4 text-warning-ink" aria-hidden />
            Recommendation rules ({s.screening_version}): <strong className="text-fg">Strong match</strong> — score ≥ {RULES.strong.minScore}, coverage ≥ {RULES.strong.minCoverage}% and no missing required skills; <strong className="text-fg">Potential match</strong> — score ≥ {RULES.potential.minScore}; otherwise <strong className="text-fg">Low match</strong>.
          </p>
        </div>
      </Card>
    </div>
  );
}

function InfoCard({ icon, title, children, wide }: { icon: ReactNode; title: string; children: ReactNode; wide?: boolean }) {
  return (
    <Card as="section" aria-label={title} className={wide ? "lg:col-span-2" : undefined}>
      <div className="flex items-center gap-2 px-5 pt-5 sm:px-6">
        <span className="inline-flex size-8 items-center justify-center rounded-lg border border-ai/20 bg-ai-soft text-ai-ink [&_svg]:size-4" aria-hidden>
          {icon}
        </span>
        <h3 className="text-[0.9375rem] font-semibold text-fg">{title}</h3>
      </div>
      <div className="px-5 pt-3 pb-5 sm:px-6">{children}</div>
    </Card>
  );
}

function Bullets({ items, empty }: { items: string[]; empty: string }) {
  if (items.length === 0) return <p className="text-sm text-fg-subtle">{empty}</p>;
  return (
    <ul className="flex list-disc flex-col gap-1.5 pl-5 text-sm text-fg-muted marker:text-ai">
      {items.map((x, i) => (
        <li key={i}>{x}</li>
      ))}
    </ul>
  );
}
