import { Eye } from "lucide-react";
import Link from "next/link";
import { LocalTime } from "@/components/ui/local-time";
import { Table, TBody, TD, TH, THead, TR } from "@/components/ui/table";
import type { ScreeningListItem } from "@/lib/ai/queries";
import { RecommendationBadge, ScreeningStatusBadge } from "./ai-badges";

interface Props {
  rows: ScreeningListItem[];
  caption: string;
  /** Hide columns that are constant in context (e.g. on a candidate page). */
  hide?: ("candidate" | "job")[];
  /** Highlight the row currently being viewed. */
  currentId?: string;
}

export function ScreeningHistoryTable({ rows, caption, hide = [], currentId }: Props) {
  return (
    <Table caption={caption}>
      <THead>
        <tr>
          {!hide.includes("candidate") && <TH>Candidate</TH>}
          {!hide.includes("job") && <TH>Job</TH>}
          <TH className="text-right">Score</TH>
          <TH>Recommendation</TH>
          <TH>Status</TH>
          <TH>Date</TH>
          <TH className="text-right">
            <span className="sr-only">Actions</span>
          </TH>
        </tr>
      </THead>
      <TBody>
        {rows.map((r) => (
          <TR key={r.screening_id} className={r.screening_id === currentId ? "bg-ai-soft/40" : undefined}>
            {!hide.includes("candidate") && (
              <TD className="min-w-[10rem]">
                <Link href={`/hr/candidates/${r.candidate_id}`} className="font-semibold text-fg hover:text-brand-ink hover:underline">
                  {r.candidate_name}
                </Link>
              </TD>
            )}
            {!hide.includes("job") && (
              <TD className="min-w-[10rem]">
                {r.job_id ? (
                  <Link href={`/hr/jobs/${r.job_id}`} className="hover:text-brand-ink hover:underline">
                    {r.job_title}
                  </Link>
                ) : (
                  <span className="text-fg-subtle">{r.job_title}</span>
                )}
              </TD>
            )}
            <TD className="text-right font-bold text-fg tabular-nums">{r.overall_match_score ?? "—"}</TD>
            <TD>
              <RecommendationBadge value={r.recommendation} />
            </TD>
            <TD>
              <ScreeningStatusBadge status={r.status} />
            </TD>
            <TD className="whitespace-nowrap">
              <LocalTime iso={r.created_at} />
            </TD>
            <TD className="text-right">
              {r.screening_id === currentId ? (
                <span className="text-xs font-semibold text-ai-ink">Viewing</span>
              ) : (
                <Link
                  href={`/hr/screening/${r.screening_id}`}
                  className="inline-flex h-8 items-center gap-1.5 rounded-md px-2.5 text-[0.8125rem] font-semibold text-fg-muted transition-colors hover:bg-subtle hover:text-fg"
                >
                  <Eye className="size-4" aria-hidden /> View
                </Link>
              )}
            </TD>
          </TR>
        ))}
      </TBody>
    </Table>
  );
}
