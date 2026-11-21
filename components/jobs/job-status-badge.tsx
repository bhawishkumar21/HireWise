import { Badge } from "@/components/ui/badge";
import { JOB_STATUS_META } from "@/lib/labels";
import type { JobStatus } from "@/lib/types";

export function JobStatusBadge({ status, size = "sm" }: { status: JobStatus; size?: "sm" | "md" }) {
  const meta = JOB_STATUS_META[status];
  return (
    <Badge tone={meta.tone} dot={meta.dot} size={size}>
      {meta.label}
    </Badge>
  );
}
