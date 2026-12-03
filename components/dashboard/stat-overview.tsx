import { BriefcaseBusiness, CalendarCheck, FileText, UserCheck, UserX, Users } from "lucide-react";
import { StatCard } from "@/components/ui/stat-card";
import type { DashboardSummary } from "@/lib/types";

/** The six headline counters. Trends appear only for metrics with timestamps. */
export function StatOverview({ summary }: { summary: DashboardSummary }) {
  return (
    <section aria-label="Overview" className="grid grid-cols-1 gap-3 min-[420px]:grid-cols-2 sm:gap-4 lg:grid-cols-3 2xl:grid-cols-6">
      <StatCard
        label="Total candidates"
        value={summary.total_candidates}
        icon={Users}
        trend={{ current: summary.candidates_last_7d, previous: summary.candidates_prev_7d, label: "this week" }}
      />
      <StatCard
        label="Total applications"
        value={summary.total_applications}
        icon={FileText}
        tone="info"
        trend={{ current: summary.applications_last_7d, previous: summary.applications_prev_7d, label: "this week" }}
      />
      <StatCard label="Active job openings" value={summary.active_jobs} icon={BriefcaseBusiness} tone="success" hint="Published jobs" href="/hr/jobs?status=published" />
      <StatCard label="Shortlisted candidates" value={summary.shortlisted_candidates} icon={UserCheck} tone="ai" hint="Shortlisted, interviewing or selected" />
      <StatCard label="Rejected candidates" value={summary.rejected_candidates} icon={UserX} tone="danger" hint="At least one rejected application" />
      <StatCard label="Scheduled interviews" value={summary.scheduled_interviews} icon={CalendarCheck} tone="warning" hint="Upcoming interviews" href="/hr/interviews?status=scheduled" />
    </section>
  );
}
