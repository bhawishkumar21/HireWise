import { CalendarX2 } from "lucide-react";
import { ButtonLink } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";

export default function AssignedSessionNotFound() {
  return (
    <Card>
      <EmptyState
        icon={<CalendarX2 />}
        title="Group interview not available"
        description="This group interview doesn't exist or isn't assigned to you."
        action={<ButtonLink href="/interviewer/interviews">Back to my interviews</ButtonLink>}
      />
    </Card>
  );
}
