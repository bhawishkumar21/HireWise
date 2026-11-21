import { SearchX } from "lucide-react";
import { ButtonLink } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";

export default function JobNotFound() {
  return (
    <Card>
      <EmptyState
        icon={<SearchX />}
        title="Job not found"
        description="This job doesn't exist or has been deleted."
        action={
          <ButtonLink href="/hr/jobs" variant="secondary" size="sm">
            Back to all jobs
          </ButtonLink>
        }
      />
    </Card>
  );
}
