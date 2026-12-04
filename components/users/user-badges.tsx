import { Badge } from "@/components/ui/badge";

type Role = "admin" | "hr" | "candidate" | "interviewer";
type Status = "active" | "deactivated" | "unconfirmed";

export function RoleBadge({ role }: { role: Role }) {
  if (role === "hr" || role === "admin") return <Badge tone="info">HR</Badge>;
  if (role === "interviewer") return <Badge>Interviewer</Badge>;
  return <Badge tone="neutral">Candidate</Badge>;
}

export function AccountStatusBadge({ status }: { status: Status }) {
  if (status === "deactivated") return <Badge tone="danger" dot="var(--danger)">Deactivated</Badge>;
  if (status === "unconfirmed") return <Badge tone="warning" dot="var(--warning)">Email not confirmed</Badge>;
  return <Badge tone="success" dot="var(--success)">Active</Badge>;
}
