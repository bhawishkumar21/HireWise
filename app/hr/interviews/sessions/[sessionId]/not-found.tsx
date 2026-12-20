import { CalendarX2 } from "lucide-react";
import { ButtonLink } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";

export default function SessionNotFound() {
  return (
    <Card>
      <EmptyState
        icon={<CalendarX2 />}
        title="Group interview not found"
        description="It may have been mistyped, or group interviews are not set up yet (database migration 0013). Interviews are never deleted, so check the list for the right one."
        action={<ButtonLink href="/hr/interviews">Back to interviews</ButtonLink>}
      />
    </Card>
  );
}
