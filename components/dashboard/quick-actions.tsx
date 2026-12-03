import { ArrowUpRight, BriefcaseBusiness, CalendarPlus, ListFilter, Plus, ScanSearch, type LucideIcon } from "lucide-react";
import Link from "next/link";
import { SoonBadge } from "@/components/ui/badge";
import { Card, CardHeader } from "@/components/ui/card";

interface QuickAction {
  label: string;
  description: string;
  icon: LucideIcon;
  href?: string; // no href = planned for a later phase
}

const ACTIONS: QuickAction[] = [
  { label: "Create a job", description: "Draft or publish a new opening", icon: Plus, href: "/hr/jobs/new" },
  { label: "Manage jobs", description: "Edit, publish, close or archive", icon: BriefcaseBusiness, href: "/hr/jobs" },
  { label: "Open candidate portal", description: "See what applicants see", icon: ArrowUpRight, href: "/portal/jobs" },
  { label: "Open the pipeline", description: "Move applications through stages", icon: ListFilter, href: "/hr/pipeline" },
  { label: "Run AI screening", description: "Advisory job-match scores", icon: ScanSearch, href: "/hr/screening" },
  { label: "Schedule interview", description: "Book a round and assign interviewers", icon: CalendarPlus, href: "/hr/interviews/new" },
];

export function QuickActions() {
  return (
    <Card as="section" aria-labelledby="quick-actions-title" className="flex flex-col">
      <CardHeader title={<span id="quick-actions-title">Quick actions</span>} description="Common tasks" />
      <ul className="grid flex-1 content-start gap-1 p-3">
        {ACTIONS.map(({ label, description, icon: Icon, href }) => {
          const inner = (
            <>
              <span
                className={
                  href
                    ? "inline-flex size-9 shrink-0 items-center justify-center rounded-lg border border-brand/20 bg-brand-soft text-brand-ink"
                    : "inline-flex size-9 shrink-0 items-center justify-center rounded-lg border border-line bg-subtle text-fg-subtle"
                }
              >
                <Icon className="size-4" aria-hidden />
              </span>
              <span className="min-w-0 flex-1">
                <span className={href ? "block text-sm font-semibold text-fg" : "block text-sm font-semibold text-fg-subtle"}>{label}</span>
                <span className="block truncate text-xs text-fg-subtle">{description}</span>
              </span>
            </>
          );
          return (
            <li key={label}>
              {href ? (
                <Link href={href} className="flex items-center gap-3 rounded-xl px-2.5 py-2 transition-colors hover:bg-subtle">
                  {inner}
                </Link>
              ) : (
                <span aria-disabled="true" title="Coming in a later phase" className="flex cursor-not-allowed items-center gap-3 rounded-xl px-2.5 py-2">
                  {inner}
                  <SoonBadge />
                  <span className="sr-only">(not available yet)</span>
                </span>
              )}
            </li>
          );
        })}
      </ul>
    </Card>
  );
}
