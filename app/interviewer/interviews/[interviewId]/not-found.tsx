import { CalendarX2 } from "lucide-react";
import { ButtonLink } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";

export default function AssignedInterviewNotFound() {
  return (
    <Card>
      <EmptyState
        icon={<CalendarX2 />}
        title="Interview not available"
        description="This interview doesn't exist or isn't assigned to you."
        action={<ButtonLink href="/interviewer/interviews">Back to my interviews</ButtonLink>}
      />
    </Card>
  );
}
