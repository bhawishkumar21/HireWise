import type { ApplicationStatus } from "@/lib/types";

export const STATUS_META: Record<
  ApplicationStatus,
  { label: string; color: string; tone: "neutral" | "info" | "good" | "critical" | "accent"; candidateLabel: string }
> = {
  // Fixed categorical slot per stage (colour follows the stage, never its rank).
  applied: { label: "Applied", color: "var(--series-1)", tone: "neutral", candidateLabel: "Application received" },
  screening: { label: "Screening", color: "var(--series-5)", tone: "info", candidateLabel: "In review" },
  under_review: { label: "Under HR review", color: "var(--series-4)", tone: "info", candidateLabel: "In review" },
  shortlisted: { label: "Shortlisted", color: "var(--series-3)", tone: "good", candidateLabel: "Shortlisted" },
  interview_scheduled: { label: "Interview scheduled", color: "var(--series-7)", tone: "accent", candidateLabel: "Interview stage" },
  interview_completed: { label: "Interview completed", color: "var(--series-2)", tone: "accent", candidateLabel: "Interview stage" },
  selected: { label: "Selected", color: "var(--series-6)", tone: "good", candidateLabel: "Selected" },
  rejected: { label: "Rejected", color: "var(--series-8)", tone: "critical", candidateLabel: "Not selected" },
};

/** Deterministic (server == client) formatting in UTC. */
export function formatDateUTC(iso: string): string {
  return new Intl.DateTimeFormat("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(iso));
}

export function formatDateTime(iso: string, timeZone?: string): string {
  return new Intl.DateTimeFormat("en-GB", {
    weekday: "short",
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
    timeZone,
    timeZoneName: "short",
  }).format(new Date(iso));
}

export function formatTime(iso: string, timeZone?: string): string {
  return new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit", timeZone }).format(
    new Date(iso),
  );
}

export function formatDayKey(iso: string, timeZone?: string): string {
  return new Intl.DateTimeFormat("en-GB", {
    weekday: "long",
    day: "numeric",
    month: "long",
    timeZone,
  }).format(new Date(iso));
}

export function formatPercent(n: number): string {
  return `${Math.round(n * 10) / 10}%`;
}
