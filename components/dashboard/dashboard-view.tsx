"use client";

import { useRouter } from "next/navigation";
import { useMemo, useState, useTransition } from "react";
import { Inbox, X } from "lucide-react";
import { Alert } from "@/components/ui/alert";
import { ButtonLink } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { Select } from "@/components/ui/input";
import { cn } from "@/lib/cn";
import { STATUS_META } from "@/lib/format";
import { APPLICATION_STATUSES, type ApplicationStatus, type DashboardData, type ScreeningCard } from "@/lib/types";
import { AnalyticsHeader } from "./analytics-header";
import { BlindToggle } from "./blind-toggle";
import { CandidateCard, type DecisionKind } from "./candidate-card";
import { DecisionModal } from "./decision-modal";

type StatusFilter = ApplicationStatus | "all";

export function DashboardView({ data }: { data: DashboardData }) {
  const router = useRouter();
  const [refreshing, startRefresh] = useTransition();
  const [jobFilter, setJobFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
  const [sort, setSort] = useState<"score" | "recent">("score");
  const [target, setTarget] = useState<{ card: ScreeningCard; kind: DecisionKind } | null>(null);
  const [toast, setToast] = useState<{ message: string; warn?: string } | null>(null);

  const jobs = useMemo(() => {
    const map = new Map<string, string>();
    for (const c of data.cards) map.set(c.job_id, c.job_title);
    return [...map.entries()].sort((a, b) => a[1].localeCompare(b[1]));
  }, [data.cards]);

  const allDepartments = useMemo(
    () => [...new Set(data.cards.map((c) => c.department))].sort((a, b) => a.localeCompare(b)),
    [data.cards],
  );

  // Job filter drives charts + cards; status filter narrows the cards only.
  const jobCards = useMemo(
    () => (jobFilter === "all" ? data.cards : data.cards.filter((c) => c.job_id === jobFilter)),
    [data.cards, jobFilter],
  );
  const visibleCards = useMemo(() => {
    const list = statusFilter === "all" ? jobCards : jobCards.filter((c) => c.status === statusFilter);
    return [...list].sort((a, b) =>
      sort === "score"
        ? (b.ai_overall_score ?? -1) - (a.ai_overall_score ?? -1)
        : b.applied_at.localeCompare(a.applied_at),
    );
  }, [jobCards, statusFilter, sort]);

  const counts = useMemo(() => {
    const c: Record<StatusFilter, number> = { all: jobCards.length, submitted: 0, pending_hr: 0, approved: 0, rejected: 0, scheduled: 0 };
    for (const card of jobCards) c[card.status] += 1;
    return c;
  }, [jobCards]);

  return (
    <div className="flex flex-col gap-6">
      <AnalyticsHeader cards={jobCards} allDepartments={allDepartments} />

      {/* Toolbar: filters in one row above the list */}
      <Card className="flex flex-col gap-3 p-2.5 lg:flex-row lg:items-center">
        <BlindToggle blind={data.blind} />
        <div className="hidden h-8 w-px bg-line lg:block" aria-hidden />
        <div className="flex flex-wrap gap-1 px-1 lg:px-0" role="group" aria-label="Filter by status">
          {(["all", ...APPLICATION_STATUSES] as StatusFilter[]).map((s) => (
            <button
              key={s}
              type="button"
              aria-pressed={statusFilter === s}
              onClick={() => setStatusFilter(s)}
              className={cn(
                "inline-flex h-8 items-center gap-1.5 rounded-lg px-2.5 text-xs font-semibold transition-colors",
                statusFilter === s ? "bg-fg text-canvas" : "text-fg-muted hover:bg-subtle hover:text-fg",
              )}
            >
              {s !== "all" && <span className="size-1.5 rounded-full" style={{ background: STATUS_META[s].color }} aria-hidden />}
              {s === "all" ? "All" : STATUS_META[s].label}
              <span className="tabular-nums opacity-60">{counts[s]}</span>
            </button>
          ))}
        </div>
        <div className="flex gap-2 px-1 pb-1 lg:ml-auto lg:p-0">
          <Select
            aria-label="Filter by job"
            controlSize="sm"
            wrapperClassName="min-w-0 flex-1 lg:w-48 lg:flex-none"
            value={jobFilter}
            onChange={(e) => setJobFilter(e.target.value)}
          >
            <option value="all">All jobs</option>
            {jobs.map(([id, title]) => (
              <option key={id} value={id}>
                {title}
              </option>
            ))}
          </Select>
          <Select
            aria-label="Sort"
            controlSize="sm"
            wrapperClassName="w-32 shrink-0"
            value={sort}
            onChange={(e) => setSort(e.target.value as "score" | "recent")}
          >
            <option value="score">Top score</option>
            <option value="recent">Newest</option>
          </Select>
        </div>
      </Card>

      {toast && (
        <Alert
          tone="success"
          title={toast.message}
          className="animate-rise"
          action={
            <button
              type="button"
              onClick={() => setToast(null)}
              className="-m-1 rounded-md p-1 text-fg-subtle hover:bg-subtle hover:text-fg"
              aria-label="Dismiss"
            >
              <X className="size-4" aria-hidden />
            </button>
          }
        >
          {toast.warn}
        </Alert>
      )}

      <section
        aria-label="Applicants"
        aria-busy={refreshing}
        className={cn("grid items-start gap-4 transition-opacity lg:grid-cols-2", refreshing && "opacity-60")}
      >
        {visibleCards.length === 0 ? (
          <Card className="col-span-full">
            <EmptyState
              icon={<Inbox />}
              title={data.cards.length === 0 ? "No applications yet" : "No applicants match these filters"}
              description={
                data.cards.length === 0
                  ? "Share the candidate portal so applicants can start applying."
                  : "Try a different status or job filter."
              }
              action={
                data.cards.length === 0 ? (
                  <ButtonLink href="/portal/apply" variant="secondary" size="sm">
                    Open candidate portal
                  </ButtonLink>
                ) : undefined
              }
            />
          </Card>
        ) : (
          visibleCards.map((card) => (
            <CandidateCard key={card.application_id} card={card} onDecision={(c, kind) => setTarget({ card: c, kind })} />
          ))
        )}
      </section>

      {target && (
        <DecisionModal
          card={target.card}
          kind={target.kind}
          slots={data.slots}
          onClose={() => setTarget(null)}
          onDone={(result, message) => {
            setTarget(null);
            setToast({
              message,
              warn:
                result.notification === "failed"
                  ? "The n8n notification webhook failed — the candidate email was not sent."
                  : result.notification === "skipped"
                    ? "N8N_WEBHOOK_HR_DECISION is not configured, so no email was sent."
                    : undefined,
            });
            startRefresh(() => router.refresh());
          }}
        />
      )}
    </div>
  );
}
