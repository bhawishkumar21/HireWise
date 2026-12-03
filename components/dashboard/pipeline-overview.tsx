import { ArrowRight, ClipboardCheck, FileText, History, Inbox, ScanSearch, UserCheck, UserRoundSearch, UserX, Trophy } from "lucide-react";
import Link from "next/link";
import { MatchScore } from "@/components/pipeline/application-card";
import { Avatar } from "@/components/ui/avatar";
import { Card, CardHeader } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { LocalTime } from "@/components/ui/local-time";
import { StatCard } from "@/components/ui/stat-card";
import type { ActivityEntry, PipelineCard } from "@/lib/applications/queries";
import { PIPELINE_STAGES } from "@/lib/applications/status";
import { STATUS_META } from "@/lib/format";
import type { DashboardSummary } from "@/lib/types";

/** Phase 5: pipeline counters, stage strip, review queue and recent activity — all from live records. */
export function PipelineOverview({ summary, needsReview, activity }: { summary: DashboardSummary; needsReview: PipelineCard[]; activity: ActivityEntry[] }) {
  const c = summary.status_counts;
  const n = (k: keyof typeof c) => c[k] ?? 0;
  const total = summary.total_applications;

  return (
    <section aria-labelledby="pipeline-heading" className="flex flex-col gap-4">
      <div className="flex items-end justify-between gap-3">
        <div>
          <p className="eyebrow">Recruitment pipeline</p>
          <h2 id="pipeline-heading" className="text-lg font-bold tracking-tight text-fg">
            Applications by stage
          </h2>
        </div>
        <Link href="/hr/pipeline" className="inline-flex items-center gap-1 text-sm font-semibold text-brand-ink hover:underline">
          Open pipeline <ArrowRight className="size-4" aria-hidden />
        </Link>
      </div>

      <div className="grid grid-cols-1 gap-3 min-[420px]:grid-cols-2 sm:gap-4 lg:grid-cols-3 2xl:grid-cols-6">
        <StatCard label="Total applications" value={total} icon={FileText} tone="info" href="/hr/pipeline?view=table" />
        <StatCard label="In screening" value={n("screening")} icon={ScanSearch} tone="ai" href="/hr/pipeline?status=screening" />
        <StatCard label="Under HR review" value={n("under_review")} icon={UserRoundSearch} tone="warning" href="/hr/pipeline?status=under_review" />
        <StatCard label="Shortlisted" value={n("shortlisted")} icon={UserCheck} tone="brand" href="/hr/pipeline?status=shortlisted" />
        <StatCard label="Selected" value={n("selected")} icon={Trophy} tone="success" href="/hr/pipeline?status=selected" />
        <StatCard label="Rejected applications" value={n("rejected")} icon={UserX} tone="danger" href="/hr/pipeline?status=rejected" />
      </div>

      <Card as="section" aria-labelledby="stage-strip-title" className="p-5 sm:p-6">
        <h3 id="stage-strip-title" className="text-[0.9375rem] font-semibold text-fg">
          Current hiring pipeline
        </h3>
        {total === 0 ? (
          <p className="mt-2 text-sm text-fg-subtle">No applications yet.</p>
        ) : (
          <>
            <div className="mt-4 flex h-3 overflow-hidden rounded-full bg-subtle" role="img" aria-label={PIPELINE_STAGES.map((s) => `${STATUS_META[s].label}: ${n(s)}`).join(", ")}>
              {PIPELINE_STAGES.map((s) =>
                n(s) > 0 ? <span key={s} className="h-full border-r-2 border-surface last:border-r-0" style={{ width: `${(n(s) / total) * 100}%`, background: STATUS_META[s].color }} /> : null,
              )}
            </div>
            <ol className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4 xl:grid-cols-8">
              {PIPELINE_STAGES.map((s) => (
                <li key={s}>
                  <Link href={`/hr/pipeline?status=${s}`} className="flex flex-col rounded-xl border border-line px-3 py-2 transition-colors hover:border-line-strong hover:bg-subtle/60">
                    <span className="flex items-center gap-1.5 text-xs text-fg-muted">
                      <span className="size-2 shrink-0 rounded-full" style={{ background: STATUS_META[s].color }} aria-hidden />
                      <span className="truncate">{STATUS_META[s].label}</span>
                    </span>
                    <span className="mt-0.5 text-lg font-bold text-fg tabular-nums">{n(s)}</span>
                  </Link>
                </li>
              ))}
            </ol>
          </>
        )}
      </Card>

      <div className="grid items-start gap-6 lg:grid-cols-2">
        <Card as="section" aria-labelledby="review-title">
          <CardHeader
            title={
              <span id="review-title" className="inline-flex items-center gap-2">
                <ClipboardCheck className="size-4 text-fg-subtle" aria-hidden /> Awaiting HR review
              </span>
            }
            description="Oldest first — applications in “Under HR review”."
            action={
              n("under_review") > needsReview.length ? (
                <Link href="/hr/pipeline?status=under_review" className="text-xs font-semibold whitespace-nowrap text-brand-ink hover:underline">
                  View all {n("under_review")}
                </Link>
              ) : undefined
            }
          />
          {needsReview.length === 0 ? (
            <EmptyState icon={<Inbox />} title="Nothing waiting for review" description="Applications moved to “Under HR review” appear here." className="py-8" />
          ) : (
            <ul className="divide-y divide-line px-2 pt-2 pb-3">
              {needsReview.map((a) => (
                <li key={a.application_id}>
                  <Link href={`/hr/applications/${a.application_id}`} className="flex items-center gap-3 rounded-lg px-3 py-2.5 transition-colors hover:bg-subtle/70">
                    <Avatar name={a.candidate_name} src={a.avatarUrl} size="sm" />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-semibold text-fg">{a.candidate_name}</span>
                      <span className="block truncate text-xs text-fg-subtle">
                        {a.job_title} · applied <LocalTime iso={a.applied_at} />
                      </span>
                    </span>
                    <MatchScore score={a.overall_match_score} />
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card as="section" aria-labelledby="activity-title">
          <CardHeader
            title={
              <span id="activity-title" className="inline-flex items-center gap-2">
                <History className="size-4 text-fg-subtle" aria-hidden /> Recent application activity
              </span>
            }
            description="Latest stage changes across all jobs."
          />
          {activity.length === 0 ? (
            <EmptyState icon={<History />} title="No activity yet" description="Stage changes are listed here as they happen." className="py-8" />
          ) : (
            <ol className="flex flex-col gap-0.5 px-2 pt-2 pb-3">
              {activity.map((h) => (
                <li key={h.history_id}>
                  <Link href={`/hr/applications/${h.application_id}`} className="flex items-start gap-3 rounded-lg px-3 py-2 transition-colors hover:bg-subtle/70">
                    <span className="mt-1.5 size-2.5 shrink-0 rounded-full" style={{ background: STATUS_META[h.new_status].color }} aria-hidden />
                    <span className="min-w-0 flex-1 text-sm">
                      <span className="text-fg">
                        <strong className="font-semibold">{h.candidate_name}</strong>{" "}
                        {h.old_status ? (
                          <>
                            moved to <strong className="font-semibold">{STATUS_META[h.new_status].label}</strong>
                          </>
                        ) : (
                          <>applied</>
                        )}
                      </span>
                      <span className="block truncate text-xs text-fg-subtle">
                        {h.job_title} · {h.changed_by === "candidate" ? "Candidate" : h.changed_by} · <LocalTime iso={h.changed_at} />
                      </span>
                    </span>
                  </Link>
                </li>
              ))}
            </ol>
          )}
        </Card>
      </div>
    </section>
  );
}
