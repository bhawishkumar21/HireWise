import { MessageSquareText } from "lucide-react";
import { EmptyState } from "@/components/ui/empty-state";
import { LocalTime } from "@/components/ui/local-time";
import { RATING_CRITERIA, RECOMMENDATION_META, RECOMMENDATIONS } from "@/lib/interviews/constants";
import type { AssignedInterviewer, FeedbackRecord, FeedbackRevision } from "@/lib/interviews/queries";
import { Disclosure, DisclosureGroup } from "@/components/ui/disclosure";
import { FeedbackRecommendationBadge, RatingPips } from "./interview-badges";

const avg = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0);

/** All interviewers' feedback for one interview (HR only). */
export function FeedbackSummary({ feedback, interviewers }: { feedback: FeedbackRecord[]; interviewers: AssignedInterviewer[] }) {
  const pending = interviewers.filter((i) => !feedback.some((f) => f.interviewer_id === i.interviewer_id));
  if (feedback.length === 0) {
    return (
      <EmptyState
        icon={<MessageSquareText />}
        title="No feedback yet"
        description={
          interviewers.length
            ? `Waiting for ${interviewers.map((i) => i.full_name).join(", ")}. Interviewers submit feedback from their workspace once the interview has started.`
            : "Assign interviewers to collect feedback."
        }
        className="py-8"
      />
    );
  }
  const counts = RECOMMENDATIONS.map((r) => ({ r, n: feedback.filter((f) => f.recommendation === r).length })).filter((x) => x.n > 0);

  return (
    <div className="flex flex-col gap-5">
      {/* Panel averages */}
      <div className="grid gap-4 rounded-xl border border-line bg-subtle/40 p-4 md:grid-cols-[minmax(0,1fr)_auto]">
        <dl className="grid gap-x-6 gap-y-2 sm:grid-cols-2">
          {RATING_CRITERIA.map((c) => (
            <div key={c.key} className="flex items-center justify-between gap-3">
              <dt className="text-xs text-fg-muted">{c.label}</dt>
              <dd>
                <RatingPips value={Math.round(avg(feedback.map((f) => f[c.key])) * 10) / 10} label={`${c.label} average`} />
              </dd>
            </div>
          ))}
        </dl>
        <div className="flex flex-col gap-1.5 md:border-l md:border-line md:pl-4">
          <p className="text-xs font-semibold text-fg-subtle">Recommendations</p>
          <ul className="flex flex-wrap gap-1.5 md:flex-col md:items-start">
            {counts.map(({ r, n }) => (
              <li key={r} className="flex items-center gap-1.5 text-xs text-fg-muted">
                <FeedbackRecommendationBadge value={r} /> ×{n}
              </li>
            ))}
          </ul>
        </div>
      </div>

      <ul className="flex flex-col gap-4">
        {feedback.map((f) => (
          <li key={f.feedback_id} className="rounded-xl border border-line p-4">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <p className="text-sm font-semibold text-fg">{f.interviewer_name}</p>
                <p className="text-xs text-fg-subtle">
                  {f.interviewer_designation && `${f.interviewer_designation} · `}
                  submitted <LocalTime iso={f.submitted_at} />
                  {f.updated_at !== f.submitted_at && new Date(f.updated_at).getTime() - new Date(f.submitted_at).getTime() > 1000 && (
                    <>
                      {" "}· updated <LocalTime iso={f.updated_at} />
                    </>
                  )}
                </p>
              </div>
              <FeedbackRecommendationBadge value={f.recommendation} size="md" />
            </div>
            <dl className="mt-3 grid gap-x-6 gap-y-1.5 sm:grid-cols-2">
              {RATING_CRITERIA.map((c) => (
                <div key={c.key} className="flex items-center justify-between gap-3">
                  <dt className="text-xs text-fg-muted">{c.label}</dt>
                  <dd>
                    <RatingPips value={f[c.key]} label={c.label} />
                  </dd>
                </div>
              ))}
            </dl>
            <div className="mt-3 grid gap-3 text-sm md:grid-cols-2">
              <TextBlock title="Strengths" text={f.strengths} />
              <TextBlock title="Weaknesses" text={f.improvement_areas} />
              <TextBlock title="Interview notes" text={f.comments} className="md:col-span-2" />
            </div>
            {f.revisions.length > 0 && <RevisionHistory revisions={f.revisions} />}
          </li>
        ))}
      </ul>
      {pending.length > 0 && <p className="text-xs text-fg-subtle">Still waiting for: {pending.map((p) => p.full_name).join(", ")}.</p>}
      <p className="text-xs text-fg-subtle">
        Internal — never shown to candidates or other interviewers. Recommendations are advice; the hiring decision is yours. Scale: {RECOMMENDATIONS.map((r) => RECOMMENDATION_META[r].label).join(" · ")}.
      </p>
    </div>
  );
}

function TextBlock({ title, text, className }: { title: string; text: string; className?: string }) {
  if (!text) return null;
  return (
    <div className={className}>
      <p className="text-xs font-semibold text-fg-subtle">{title}</p>
      <p className="mt-0.5 whitespace-pre-line text-fg-muted">{text}</p>
    </div>
  );
}

/** Earlier versions of one interviewer's feedback (they may edit until the final decision). */
function RevisionHistory({ revisions }: { revisions: FeedbackRevision[] }) {
  return (
    <div className="mt-4">
      <DisclosureGroup>
        <Disclosure title={`Edit history (${revisions.length} earlier version${revisions.length === 1 ? "" : "s"})`}>
          <ol className="flex flex-col gap-3">
            {revisions.map((r) => (
              <li key={r.revision_number} className="rounded-lg border border-line p-3 text-sm">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs text-fg-subtle">
                    Version {r.revision_number} · <LocalTime iso={r.recorded_at} />
                  </span>
                  <FeedbackRecommendationBadge value={r.recommendation} />
                </div>
                <p className="mt-1.5 text-xs text-fg-muted">
                  {RATING_CRITERIA.map((c) => `${c.label} ${r[c.key]}/5`).join(" · ")}
                </p>
                <div className="mt-2 grid gap-2 md:grid-cols-2">
                  <TextBlock title="Strengths" text={r.strengths} />
                  <TextBlock title="Weaknesses" text={r.improvement_areas} />
                  <TextBlock title="Interview notes" text={r.comments} className="md:col-span-2" />
                </div>
              </li>
            ))}
          </ol>
        </Disclosure>
      </DisclosureGroup>
    </div>
  );
}
