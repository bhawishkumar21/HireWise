import { SearchX } from "lucide-react";
import { ButtonLink } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";

export default function ScreeningNotFound() {
  return (
    <Card>
      <EmptyState
        icon={<SearchX />}
        title="Screening not found"
        description="This screening record doesn't exist."
        action={
          <ButtonLink href="/hr/screening" variant="secondary" size="sm">
            Back to AI Screening
          </ButtonLink>
        }
      />
    </Card>
  );
}
