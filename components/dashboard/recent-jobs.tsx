import { ArrowRight, BriefcaseBusiness } from "lucide-react";
import { JobsTable } from "@/components/jobs/jobs-table";
import { ButtonLink } from "@/components/ui/button";
import { Card, CardHeader } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import type { JobListItem } from "@/lib/types";

export function RecentJobs({ jobs }: { jobs: JobListItem[] }) {
  return (
    <Card as="section" aria-labelledby="recent-jobs-title" className="overflow-hidden">
      <CardHeader
        title={<span id="recent-jobs-title">Recent job openings</span>}
        description="Latest jobs, excluding archived"
        action={
          <ButtonLink href="/hr/jobs" variant="ghost" size="sm">
            View all jobs <ArrowRight className="size-4" aria-hidden />
          </ButtonLink>
        }
        className="pb-4"
      />
      {jobs.length === 0 ? (
        <EmptyState
          icon={<BriefcaseBusiness />}
          title="No jobs yet"
          description="Create your first job opening to start receiving applications."
          action={
            <ButtonLink href="/hr/jobs/new" size="sm">
              Create a job
            </ButtonLink>
          }
          className="border-t border-line"
        />
      ) : (
        <JobsTable jobs={jobs} compact caption="Recent job openings" />
      )}
    </Card>
  );
}
