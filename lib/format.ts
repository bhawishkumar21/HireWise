import type { ApplicationStatus } from "@/lib/types";

export const STATUS_META: Record<
  ApplicationStatus,
  { label: string; color: string; tone: "neutral" | "info" | "good" | "critical" | "accent" }
> = {
  // Colors are categorical chart slots, fixed per status (color follows the entity).
  submitted: { label: "Awaiting AI", color: "var(--series-4)", tone: "neutral" },
  pending_hr: { label: "Pending HR", color: "var(--series-1)", tone: "info" },
  approved: { label: "Approved", color: "var(--series-3)", tone: "good" },
  scheduled: { label: "Scheduled", color: "var(--series-7)", tone: "accent" },
  rejected: { label: "Rejected", color: "var(--series-2)", tone: "critical" },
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
