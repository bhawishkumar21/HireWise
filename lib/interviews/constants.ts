/* Interview labels and option lists shared by server and client code. Mirrors 0006_phase6_interviews.sql. */

import type { BadgeTone } from "@/components/ui/badge";

export const INTERVIEW_STATUSES = ["scheduled", "completed", "cancelled"] as const;
export type InterviewStatus = (typeof INTERVIEW_STATUSES)[number];

/** Types HR can choose. Legacy Phase 1 bookings may also be "phone". */
export const INTERVIEW_TYPES = ["online", "onsite"] as const;
export type InterviewType = (typeof INTERVIEW_TYPES)[number];
export type StoredInterviewType = InterviewType | "phone";

export const ROUND_PRESETS = ["Initial Screening Interview", "Technical Interview", "HR Interview", "Final Interview"] as const;

export const RECOMMENDATIONS = ["strongly_recommended", "recommended", "neutral", "not_recommended"] as const;
export type Recommendation = (typeof RECOMMENDATIONS)[number];

export const DECISIONS = ["next_round", "selected", "rejected", "on_hold"] as const;
export type InterviewDecision = (typeof DECISIONS)[number];

export const HISTORY_ACTIONS = [
  "scheduled",
  "updated",
  "rescheduled",
  "cancelled",
  "completed",
  "feedback_submitted",
  "feedback_updated",
  "decision_recorded",
] as const;
export type HistoryAction = (typeof HISTORY_ACTIONS)[number];

export const INTERVIEW_STATUS_META: Record<InterviewStatus, { label: string; tone: BadgeTone; color: string }> = {
  scheduled: { label: "Scheduled", tone: "info", color: "var(--info)" },
  completed: { label: "Completed", tone: "success", color: "var(--success)" },
  cancelled: { label: "Cancelled", tone: "neutral", color: "var(--fg-subtle)" },
};

export const INTERVIEW_TYPE_LABEL: Record<StoredInterviewType, string> = {
  online: "Online",
  onsite: "On-site",
  phone: "Phone",
};

export const RECOMMENDATION_META: Record<Recommendation, { label: string; tone: BadgeTone }> = {
  strongly_recommended: { label: "Strongly recommended", tone: "success" },
  recommended: { label: "Recommended", tone: "brand" },
  neutral: { label: "Neutral", tone: "neutral" },
  not_recommended: { label: "Not recommended", tone: "danger" },
};

export const DECISION_META: Record<InterviewDecision, { label: string; description: string; tone: BadgeTone }> = {
  next_round: { label: "Move to next round", description: "Keep the candidate in the interview stage and schedule another round.", tone: "info" },
  selected: { label: "Select candidate", description: "Final hiring decision. The application moves to Selected.", tone: "success" },
  rejected: { label: "Reject candidate", description: "Final decision. The application moves to Rejected.", tone: "danger" },
  on_hold: { label: "Keep under review", description: "No decision yet. The application stays in Interview completed.", tone: "warning" },
};

export const HISTORY_ACTION_LABEL: Record<HistoryAction, string> = {
  scheduled: "Interview scheduled",
  updated: "Details updated",
  rescheduled: "Interview rescheduled",
  cancelled: "Interview cancelled",
  completed: "Interview completed",
  feedback_submitted: "Feedback submitted",
  feedback_updated: "Feedback updated",
  decision_recorded: "Decision recorded",
};

export const RATING_CRITERIA = [
  { key: "technical_knowledge_rating", label: "Technical knowledge" },
  { key: "communication_rating", label: "Communication skills" },
  { key: "problem_solving_rating", label: "Problem-solving ability" },
  { key: "experience_rating", label: "Relevant experience" },
  { key: "overall_rating", label: "Overall performance" },
] as const;
export type RatingKey = (typeof RATING_CRITERIA)[number]["key"];

export const RATING_LABELS = ["", "Poor", "Fair", "Good", "Very good", "Excellent"] as const;

/** Application stages from which an interview can be scheduled. */
export const SCHEDULABLE_STATUSES = ["shortlisted", "interview_scheduled", "interview_completed"] as const;
