import { UserX } from "lucide-react";
import { ButtonLink } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";

export default function CandidateNotFound() {
  return (
    <Card>
      <EmptyState
        icon={<UserX />}
        title="Candidate not found"
        description="This profile doesn't exist or has been deleted."
        action={
          <ButtonLink href="/hr/candidates" variant="secondary" size="sm">
            Back to all candidates
          </ButtonLink>
        }
      />
    </Card>
  );
}
