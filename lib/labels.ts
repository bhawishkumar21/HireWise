/* Display labels and option lists shared by server and client code. */

import type { ApplicationStatus, JobStatus, JobVisibility, WorkplaceType } from "@/lib/types";

type Tone = "neutral" | "success" | "warning";

export const JOB_STATUS_META: Record<JobStatus, { label: string; tone: Tone; dot: string; description: string }> = {
  draft: { label: "Draft", tone: "neutral", dot: "var(--fg-subtle)", description: "Only visible to HR" },
  published: { label: "Published", tone: "success", dot: "var(--success)", description: "Accepting applications" },
  closed: { label: "Closed", tone: "warning", dot: "var(--warning)", description: "No longer accepting applications" },
  archived: { label: "Archived", tone: "neutral", dot: "var(--line-strong)", description: "Hidden from active lists" },
};

export const WORKPLACE_LABEL: Record<WorkplaceType, string> = {
  on_site: "On-site",
  remote: "Remote",
  hybrid: "Hybrid",
};

export const VISIBILITY_META: Record<JobVisibility, { label: string; description: string }> = {
  public: { label: "Public", description: "Listed on the candidate portal" },
  internal: { label: "Internal", description: "Hidden from the portal; shared directly" },
};

export const JOB_SORT_OPTIONS = [
  { value: "newest", label: "Newest first" },
  { value: "oldest", label: "Oldest first" },
  { value: "title", label: "Title A–Z" },
  { value: "deadline", label: "Deadline soonest" },
  { value: "applications", label: "Most applications" },
] as const;
export type JobSort = (typeof JOB_SORT_OPTIONS)[number]["value"];

export const APPLICATION_SORT_OPTIONS = [
  { value: "newest", label: "Newest first" },
  { value: "oldest", label: "Oldest first" },
  { value: "score", label: "Highest AI score" },
  { value: "name", label: "Candidate A–Z" },
] as const;
export type ApplicationSort = (typeof APPLICATION_SORT_OPTIONS)[number]["value"];

export const APPLICATION_STATUS_ORDER: ApplicationStatus[] = [
  "applied",
  "screening",
  "under_review",
  "shortlisted",
  "interview_scheduled",
  "interview_completed",
  "selected",
  "rejected",
];

export function formatExperience(min: number, max: number | null): string {
  const fmt = (n: number) => (Number.isInteger(n) ? String(n) : n.toFixed(1));
  if (max === null) return min === 0 ? "Any experience" : `${fmt(min)}+ yrs`;
  if (min === max) return `${fmt(min)} yrs`;
  return `${fmt(min)}–${fmt(max)} yrs`;
}
