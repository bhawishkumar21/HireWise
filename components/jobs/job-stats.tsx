import { Archive, BriefcaseBusiness, CircleCheck, FilePen, Lock } from "lucide-react";
import { StatCard } from "@/components/ui/stat-card";
import type { JobStats as JobStatsData } from "@/lib/types";

export function JobStats({ stats }: { stats: JobStatsData }) {
  return (
    <section aria-label="Job statistics" className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
      <StatCard
        label="Total jobs"
        value={stats.total}
        icon={BriefcaseBusiness}
        hint={
          stats.archived > 0 ? (
            <span className="inline-flex items-center gap-1">
              <Archive className="size-3" aria-hidden /> {stats.archived} archived
            </span>
          ) : undefined
        }
      />
      <StatCard label="Active jobs" value={stats.published} icon={CircleCheck} tone="success" hint="Published & accepting" href="/hr/jobs?status=published" />
      <StatCard label="Draft jobs" value={stats.draft} icon={FilePen} tone="info" hint="Not yet published" href="/hr/jobs?status=draft" />
      <StatCard label="Closed jobs" value={stats.closed} icon={Lock} tone="warning" hint="No longer accepting" href="/hr/jobs?status=closed" />
    </section>
  );
}
