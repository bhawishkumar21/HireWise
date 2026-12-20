import { Building2, CalendarCheck2, CalendarX2, Clock, Phone, UsersRound, Video } from "lucide-react";
import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/cn";
import {
  DECISION_META,
  INTERVIEW_STATUS_META,
  INTERVIEW_TYPE_LABEL,
  RATING_LABELS,
  RECOMMENDATION_META,
  type InterviewDecision,
  type InterviewStatus,
  type Recommendation,
  type StoredInterviewType,
} from "@/lib/interviews/constants";

const STATUS_ICON = { scheduled: Clock, completed: CalendarCheck2, cancelled: CalendarX2 } as const;

export function InterviewStatusBadge({ status, size = "sm" }: { status: InterviewStatus; size?: "sm" | "md" }) {
  const meta = INTERVIEW_STATUS_META[status];
  const Icon = STATUS_ICON[status];
  return (
    <Badge tone={meta.tone} size={size} icon={<Icon className="size-3" aria-hidden />}>
      {meta.label}
    </Badge>
  );
}

export function InterviewTypeBadge({ type }: { type: StoredInterviewType }) {
  const Icon = type === "onsite" ? Building2 : type === "phone" ? Phone : Video;
  return (
    <Badge tone="neutral" icon={<Icon className="size-3" aria-hidden />} className="bg-surface">
      {INTERVIEW_TYPE_LABEL[type]}
    </Badge>
  );
}

export function FeedbackRecommendationBadge({ value, size = "sm" }: { value: Recommendation; size?: "sm" | "md" }) {
  const meta = RECOMMENDATION_META[value];
  return (
    <Badge tone={meta.tone} size={size}>
      {meta.label}
    </Badge>
  );
}

export function DecisionBadge({ value }: { value: InterviewDecision }) {
  const meta = DECISION_META[value];
  return <Badge tone={meta.tone}>{meta.label.replace(" candidate", "")}</Badge>;
}

/** 1–5 rating as five pips plus the number (the text carries the meaning). */
export function RatingPips({ value, label, className }: { value: number; label?: string; className?: string }) {
  return (
    <span className={cn("inline-flex items-center gap-2", className)} title={`${value}/5 · ${RATING_LABELS[Math.round(value)] ?? ""}`}>
      <span className="inline-flex gap-0.5" aria-hidden>
        {[1, 2, 3, 4, 5].map((i) => (
          <span key={i} className={cn("h-1.5 w-3.5 rounded-full", i <= Math.round(value) ? "bg-brand" : "bg-line-strong/60")} />
        ))}
      </span>
      <span className="text-xs font-semibold text-fg tabular-nums">
        {Number.isInteger(value) ? value : value.toFixed(1)}
        <span className="font-normal text-fg-subtle">/5</span>
      </span>
      {label && <span className="sr-only">{label}</span>}
    </span>
  );
}

/** Marks a candidate's interview that is part of a group session (0013); links to the session for HR. */
export function GroupInterviewBadge({ href }: { href?: string }) {
  const badge = (
    <Badge tone="brand" icon={<UsersRound className="size-3" aria-hidden />}>
      Group
    </Badge>
  );
  return href ? (
    <Link href={href} title="Open the group session" className="inline-flex rounded-full focus-visible:ring-2 focus-visible:ring-brand/40">
      {badge}
    </Link>
  ) : (
    badge
  );
}
