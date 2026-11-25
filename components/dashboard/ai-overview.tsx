import { ArrowRight, CircleAlert, FileClock, FileCheck2, ScanSearch, UserCheck } from "lucide-react";
import Link from "next/link";
import { RecommendationBadge, ScreeningStatusBadge } from "@/components/ai/ai-badges";
import { ButtonLink } from "@/components/ui/button";
import { Card, CardHeader } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { LocalTime } from "@/components/ui/local-time";
import { StatCard } from "@/components/ui/stat-card";
import type { AiSummary, ScreeningListItem } from "@/lib/ai/queries";

/** Phase 4 dashboard row: parsing/screening counters + recent results. */
export function AiOverview({ summary, recent }: { summary: AiSummary; recent: ScreeningListItem[] }) {
  return (
    <section aria-label="AI screening" className="grid gap-6 xl:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]">
      <div className="grid grid-cols-2 gap-3 sm:gap-4">
        <StatCard label="Resumes pending parsing" value={summary.parsing_pending} icon={FileClock} tone="info" hint={`of ${summary.resumes_total} resume version${summary.resumes_total === 1 ? "" : "s"}`} />
        <StatCard
          label="Parsing completed"
          value={summary.parsing_completed}
          icon={FileCheck2}
          tone="success"
          hint={summary.parsing_review_required ? `${summary.parsing_review_required} awaiting review` : "All reviewed"}
        />
        <StatCard label="Parsing failed" value={summary.parsing_failed} icon={CircleAlert} tone="danger" hint="Latest attempt failed" />
        <StatCard label="Candidates screened" value={summary.candidates_screened} icon={UserCheck} tone="ai" hint={`${summary.screenings_completed} completed screening${summary.screenings_completed === 1 ? "" : "s"}`} href="/hr/screening" />
      </div>

      <Card as="section" aria-labelledby="recent-screenings-title" className="flex flex-col">
        <CardHeader
          title={<span id="recent-screenings-title">Recent screening results</span>}
          description="Advisory AI job-match scores"
          action={
            <ButtonLink href="/hr/screening" variant="ghost" size="sm">
              All <ArrowRight className="size-4" aria-hidden />
            </ButtonLink>
          }
        />
        {recent.length === 0 ? (
          <EmptyState icon={<ScanSearch />} title="No screenings yet" description="Parse a resume, then screen the candidate against a job." className="py-8" />
        ) : (
          <ul className="flex flex-col divide-y divide-line px-5 py-2 sm:px-6">
            {recent.map((s) => (
              <li key={s.screening_id}>
                <Link href={`/hr/screening/${s.screening_id}`} className="flex items-center gap-3 py-2.5 hover:opacity-80">
                  <span className="w-10 shrink-0 text-right text-lg font-bold text-fg tabular-nums">{s.overall_match_score ?? "—"}</span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-semibold text-fg">{s.candidate_name}</span>
                    <span className="block truncate text-xs text-fg-subtle">
                      {s.job_title} · <LocalTime iso={s.created_at} />
                    </span>
                  </span>
                  {s.status === "completed" ? <RecommendationBadge value={s.recommendation} /> : <ScreeningStatusBadge status={s.status} />}
                </Link>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </section>
  );
}
