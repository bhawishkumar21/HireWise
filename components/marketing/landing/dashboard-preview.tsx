import { BriefcaseBusiness, CalendarCheck, CalendarClock, ChartPie, Gavel, LayoutDashboard, SquareKanban, UserCheck, Users } from "lucide-react";
import { LogoMark } from "@/components/brand/logo";
import { cn } from "@/lib/cn";

/* Frontend-only picture of the HR workspace dashboard (sample data, no real records). */

const NAV = [
  { label: "Dashboard", icon: LayoutDashboard, on: true },
  { label: "Jobs", icon: BriefcaseBusiness },
  { label: "Candidates", icon: Users },
  { label: "Recruitment Pipeline", icon: SquareKanban },
  { label: "Interviews", icon: CalendarClock },
  { label: "Hiring Decisions", icon: Gavel },
  { label: "Reports & Analytics", icon: ChartPie },
];

const STATS = [
  { label: "Active jobs", value: 4, icon: BriefcaseBusiness },
  { label: "Total applicants", value: 38, icon: Users },
  { label: "Upcoming interviews", value: 6, icon: CalendarCheck },
  { label: "Selected candidates", value: 3, icon: UserCheck },
];

const UPCOMING = [
  { name: "Usman Farooq", round: "Technical Interview", when: "Tue 11:00" },
  { name: "Sara Javed", round: "HR Interview", when: "Wed 15:30" },
  { name: "Bilal Ahmed", round: "Initial Screening", when: "Thu 10:00" },
];

export function DashboardPreview() {
  return (
    <div className="hw-frame overflow-hidden rounded-[1.75rem]" aria-hidden>
      <div className="grid md:grid-cols-[13.5rem_1fr]">
        <aside className="hidden flex-col gap-0.5 border-r border-line bg-surface p-3 md:flex">
          <div className="mb-3 flex items-center gap-2 px-2 pt-1">
            <LogoMark className="size-6" />
            <span className="text-sm font-bold text-fg">HireWise</span>
          </div>
          {NAV.map((n) => (
            <span
              key={n.label}
              className={cn("flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-[0.8125rem]", n.on ? "bg-brand-soft font-semibold text-brand-ink" : "text-fg-muted")}
            >
              <n.icon className="size-4" />
              {n.label}
            </span>
          ))}
        </aside>
        <div className="flex flex-col gap-4 bg-canvas p-4 sm:p-6">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-lg font-bold text-fg">Dashboard</p>
              <p className="text-xs text-fg-muted">Your hiring at a glance.</p>
            </div>
            <span className="rounded-full bg-surface px-2.5 py-1 text-[0.6875rem] font-medium text-fg-subtle ring-1 ring-line">Sample data</span>
          </div>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            {STATS.map((s) => (
              <div key={s.label} className="rounded-2xl border border-line bg-surface p-3.5">
                <div className="flex items-start justify-between">
                  <span className="text-[0.75rem] font-semibold text-fg-muted">{s.label}</span>
                  <s.icon className="size-4 text-brand-ink" />
                </div>
                <p className="mt-1.5 text-2xl font-bold text-fg tabular-nums">{s.value}</p>
              </div>
            ))}
          </div>
          <div className="grid gap-3 lg:grid-cols-[1.2fr_1fr]">
            <div className="rounded-2xl border border-line bg-surface p-4">
              <p className="text-sm font-semibold text-fg">Hiring funnel</p>
              <ul className="mt-3 flex flex-col gap-2">
                {[
                  ["Applications received", 100],
                  ["Under review", 68],
                  ["Shortlisted", 42],
                  ["Interview", 24],
                  ["Selected", 9],
                ].map(([l, v]) => (
                  <li key={l} className="grid grid-cols-[8.5rem_1fr] items-center gap-3 text-[0.75rem]">
                    <span className="truncate text-fg-muted">{l}</span>
                    <span className="h-2.5 rounded-[4px] bg-[var(--series-1)]" style={{ width: `${v}%` }} />
                  </li>
                ))}
              </ul>
            </div>
            <div className="rounded-2xl border border-line bg-surface p-4">
              <p className="text-sm font-semibold text-fg">Upcoming interviews</p>
              <ul className="mt-2 divide-y divide-line">
                {UPCOMING.map((u) => (
                  <li key={u.name} className="flex items-center gap-2.5 py-2">
                    <span className="inline-flex size-7 items-center justify-center rounded-full bg-brand-soft text-[0.625rem] font-bold text-brand-ink">
                      {u.name.split(" ").map((p) => p[0]).join("")}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[0.8125rem] font-semibold text-fg">{u.name}</span>
                      <span className="block truncate text-[0.6875rem] text-fg-muted">{u.round}</span>
                    </span>
                    <span className="text-[0.6875rem] font-semibold text-fg-muted">{u.when}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
