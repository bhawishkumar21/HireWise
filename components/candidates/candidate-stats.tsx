import { FileCheck2, UserCheck, UserPlus, Users } from "lucide-react";
import { StatCard } from "@/components/ui/stat-card";
import type { CandidateStats as Stats } from "@/lib/candidates/types";

export function CandidateStats({ stats }: { stats: Stats }) {
  return (
    <section aria-label="Candidate statistics" className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
      <StatCard label="Total candidates" value={stats.total} icon={Users} />
      <StatCard label="Active candidates" value={stats.active} icon={UserCheck} tone="success" hint="Status set to active" href="/hr/candidates?status=active" />
      <StatCard label="With resumes" value={stats.with_resume} icon={FileCheck2} tone="info" hint="At least one resume uploaded" href="/hr/candidates?resume=yes" />
      <StatCard label="Recently added" value={stats.recent_30d} icon={UserPlus} tone="ai" hint="In the last 30 days" />
    </section>
  );
}
