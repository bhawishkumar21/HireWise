import Link from "next/link";
import { Card, CardHeader } from "@/components/ui/card";
import { LocalTime } from "@/components/ui/local-time";
import type { ScreeningListItem } from "@/lib/ai/queries";
import { RecommendationBadge, ScreeningStatusBadge } from "./ai-badges";
import { RunScreeningForm } from "./run-screening";

/** Side card on the HR candidate profile: this candidate's screenings + run one. */
export function CandidateScreeningsCard({
  candidateId,
  screenings,
  jobs,
  aiConfigured,
}: {
  candidateId: string;
  screenings: ScreeningListItem[];
  jobs: { job_id: string; title: string }[];
  aiConfigured: boolean;
}) {
  return (
    <Card as="section" aria-labelledby="cand-screenings-title">
      <CardHeader title={<span id="cand-screenings-title">AI screenings</span>} description="Job-match results for this candidate (advisory)." />
      <div className="flex flex-col gap-3 px-5 pt-4 pb-5 sm:px-6">
        <RunScreeningForm jobs={jobs} candidates={[]} fixedCandidateId={candidateId} aiConfigured={aiConfigured} />
        {screenings.length === 0 ? (
          <p className="text-sm text-fg-subtle">Not screened against any job yet.</p>
        ) : (
          <ul className="flex flex-col divide-y divide-line">
            {screenings.map((s) => (
              <li key={s.screening_id}>
                <Link href={`/hr/screening/${s.screening_id}`} className="flex items-center gap-3 py-2.5 hover:opacity-80">
                  <span className="w-10 shrink-0 text-right text-lg font-bold text-fg tabular-nums">{s.overall_match_score ?? "—"}</span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-semibold text-fg">{s.job_title}</span>
                    <span className="block text-xs text-fg-subtle">
                      <LocalTime iso={s.created_at} />
                    </span>
                  </span>
                  {s.status === "completed" ? <RecommendationBadge value={s.recommendation} /> : <ScreeningStatusBadge status={s.status} />}
                </Link>
              </li>
            ))}
          </ul>
        )}
      </div>
    </Card>
  );
}
