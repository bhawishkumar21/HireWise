import { CircleAlert } from "lucide-react";
import { Card } from "@/components/ui/card";
import { cn } from "@/lib/cn";

/** Maps known setup problems to an actionable hint; never shows raw errors. */
export function describeLoadError(err: unknown): string {
  const msg = err instanceof Error ? err.message : String(err);
  if (/permission denied/i.test(msg)) {
    return "The database denied access. Run supabase/migrations/0002_phase2_jobs_dashboard.sql in the Supabase SQL Editor — it adds the required grants.";
  }
  if (/schema cache|does not exist|Could not find/i.test(msg)) {
    return "Required tables or views are missing. Apply the migrations in supabase/migrations (0002 adds the Phase 2 schema).";
  }
  if (/Missing environment variable/i.test(msg)) {
    return "Supabase is not configured. Copy .env.example to .env.local and add your project keys.";
  }
  return "Something went wrong while loading this section. Refresh the page to try again.";
}

/** Error state for a dashboard/list section that failed to load. */
export function SectionError({ title, error, className }: { title: string; error: unknown; className?: string }) {
  return (
    <Card role="alert" className={cn("flex items-start gap-3 border-danger/25 p-5", className)}>
      <span className="inline-flex size-9 shrink-0 items-center justify-center rounded-lg bg-danger-soft text-danger-ink">
        <CircleAlert className="size-4" aria-hidden />
      </span>
      <div>
        <p className="text-sm font-semibold text-fg">{title}</p>
        <p className="mt-0.5 text-sm text-fg-muted">{describeLoadError(error)}</p>
      </div>
    </Card>
  );
}
