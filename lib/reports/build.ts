import "server-only";
import {
  buildFunnel,
  computeMetrics,
  filterApps,
  historyIndex,
  interviewOutcomes,
  jobPerformance,
  type Filters,
  type RawData,
} from "@/lib/analytics/queries";
import { inPeriod, type Period } from "@/lib/analytics/period";
import { formatDateUTC, STATUS_META } from "@/lib/format";
import type { ApplicationStatus } from "@/lib/types";
import type { ReportDocument } from "./document";

export const REPORTS = [
  { key: "summary", title: "Recruitment Summary Report", description: "Headline numbers, the hiring funnel and interview outcomes." },
  { key: "jobs", title: "Job Performance Report", description: "Applications, shortlists, interviews and hires for each job." },
  { key: "applications", title: "Candidate & Application Report", description: "Every application with candidate, job, status and AI score." },
  { key: "funnel", title: "Hiring Funnel Report", description: "How many applications reached each stage, with conversion rates." },
  { key: "interviews", title: "Interview Report", description: "Interviews held in the period, with status and interviewers." },
  { key: "decisions", title: "Hiring Decisions Report", description: "Candidates selected or rejected in the period." },
] as const;
export type ReportKey = (typeof REPORTS)[number]["key"];

export interface ReportOptions extends Filters {
  status: ApplicationStatus | "all";
  organization: string;
  generatedBy: string;
  jobTitle: string | null;
}

const pct = (v: number | null) => (v === null ? "-" : `${Math.round(v * 1000) / 10}%`);
const score = (v: number | null) => (v === null ? "Not screened" : `${Math.round(v)}%`);
const n = (v: number) => v.toLocaleString("en");

function filterLabels(o: ReportOptions, withStatus: boolean): string[] {
  const f = [`Period: ${o.period.label}`, `Job: ${o.jobTitle ?? "All jobs"}`];
  if (withStatus) f.push(`Status: ${o.status === "all" ? "All statuses" : STATUS_META[o.status].label}`);
  return f;
}

function interviewTime(iso: string, tz: string): string {
  return new Intl.DateTimeFormat("en-GB", { dateStyle: "medium", timeStyle: "short", timeZone: tz }).format(new Date(iso)) + ` (${tz})`;
}

const FUNNEL_NOTE = "Funnel: applications received in the period, counted at the furthest stage each has reached (from the pipeline's status history).";
const EVENT_NOTE = "Shortlisted, selected and rejected counts are stage changes made during the period.";

export function buildReport(key: ReportKey, raw: RawData, o: ReportOptions): ReportDocument {
  const meta = REPORTS.find((r) => r.key === key)!;
  const base = { organization: o.organization, title: meta.title, generatedAt: new Date(), generatedBy: o.generatedBy };
  const idx = historyIndex(raw.history);
  const { cohort } = filterApps(raw, o);

  switch (key) {
    case "summary": {
      const m = computeMetrics(raw, o);
      const f = buildFunnel(cohort, idx);
      const io = interviewOutcomes(raw, o);
      return {
        ...base,
        filters: filterLabels(o, false),
        summary: [
          ["Total jobs (not archived)", n(m.totalJobs)],
          ["Active jobs", n(m.activeJobs)],
          ["Closed jobs", n(m.closedJobs)],
          ["Total applicants (people)", n(m.applicants)],
          ["Applications received", n(m.applications)],
          ["Shortlisted", n(m.shortlisted)],
          ["Rejected", n(m.rejected)],
          ["Selected", n(m.selected)],
          ["Upcoming interviews", n(m.upcomingInterviews)],
          ["Completed interviews", n(m.completedInterviews)],
          ["Selection rate", pct(m.selectionRate)],
        ],
        tables: [
          {
            title: "Hiring funnel",
            columns: [{ label: "Stage", weight: 2 }, { label: "Applications", align: "right" }, { label: "% of received", align: "right" }],
            rows: [...f.stages.map((s) => [s.label, n(s.count), pct(s.ofReceived)]), ["Rejected", n(f.rejected), pct(cohort.length ? f.rejected / cohort.length : null)]],
          },
          {
            title: "Interview outcomes",
            columns: [{ label: "Measure", weight: 2 }, { label: "Count", align: "right" }],
            rows: [
              ["Interviews in the period", n(io.scheduled)],
              ["Completed", n(io.completed)],
              ["Cancelled", n(io.cancelled)],
              ["Rescheduled at least once", n(io.rescheduled)],
              ["Interviewed, then selected", n(io.afterInterview.selected)],
              ["Interviewed, then rejected", n(io.afterInterview.rejected)],
              ["Interviewed, awaiting decision", n(io.afterInterview.awaiting)],
            ],
          },
        ],
        notes: ["Total applicants counts people; applications counts records (one person can apply to several jobs).", EVENT_NOTE, FUNNEL_NOTE, "Jobs and upcoming interviews are current counts."],
      };
    }
    case "jobs": {
      const rows = jobPerformance(raw, o);
      return {
        ...base,
        filters: filterLabels(o, false),
        summary: [
          ["Jobs listed", n(rows.length)],
          ["Applications", n(rows.reduce((s, r) => s + r.applications, 0))],
          ["Selected", n(rows.reduce((s, r) => s + r.selected, 0))],
        ],
        tables: [
          {
            title: "Performance by job",
            columns: [
              { label: "Job", weight: 2.4 },
              { label: "Department", weight: 1.4 },
              { label: "Status" },
              { label: "Applications", align: "right" },
              { label: "Shortlisted", align: "right" },
              { label: "Interviewed", align: "right" },
              { label: "Selected", align: "right" },
              { label: "Rejected", align: "right" },
              { label: "Selection rate", align: "right" },
              { label: "Avg AI score", align: "right" },
            ],
            rows: rows.map((r) => [r.title, r.department, r.status, n(r.applications), n(r.shortlisted), n(r.interviewed), n(r.selected), n(r.rejected), pct(r.selectionRate), r.avgScore === null ? "-" : `${Math.round(r.avgScore)}%`]),
            empty: "No jobs match this selection.",
          },
        ],
        notes: ["Counts cover applications received in the period. Shortlisted and Interviewed include applications that went further.", "Selection rate = selected ÷ applications."],
      };
    }
    case "applications": {
      const rows = (o.status === "all" ? cohort : cohort.filter((a) => a.status === o.status)).sort((a, b) => b.applied_at.localeCompare(a.applied_at));
      return {
        ...base,
        filters: filterLabels(o, true),
        summary: [
          ["Applications", n(rows.length)],
          ["Applicants (people)", n(new Set(rows.map((r) => r.candidate_id)).size)],
          ["Screened by AI", n(rows.filter((r) => r.overall_match_score !== null).length)],
        ],
        tables: [
          {
            title: "Applications",
            columns: [
              { label: "Candidate", weight: 1.6 },
              { label: "Email", weight: 2.2 },
              { label: "Job", weight: 1.8 },
              { label: "Applied on" },
              { label: "Status", weight: 1.3 },
              { label: "AI score", align: "right", weight: 0.9 },
            ],
            rows: rows.map((r) => [r.candidate_name, r.candidate_email, r.job_title, formatDateUTC(r.applied_at), STATUS_META[r.status].label, score(r.overall_match_score)]),
            empty: "No applications match this selection.",
          },
        ],
        notes: ["Applications received in the period. Status is the current pipeline stage."],
      };
    }
    case "funnel": {
      const f = buildFunnel(cohort, idx);
      return {
        ...base,
        filters: filterLabels(o, false),
        summary: [
          ["Applications received", n(cohort.length)],
          ["Selected", n(f.stages.at(-1)!.count)],
          ["Rejected", n(f.rejected)],
          ["Selection rate", pct(cohort.length ? f.stages.at(-1)!.count / cohort.length : null)],
        ],
        tables: [
          {
            title: "Hiring funnel",
            columns: [{ label: "Stage", weight: 1.6 }, { label: "Applications", align: "right" }, { label: "% of received", align: "right" }, { label: "% of previous stage", align: "right" }, { label: "Counted as", weight: 3 }],
            rows: f.stages.map((s, i) => {
              const prev = i > 0 ? f.stages[i - 1].count : null;
              const step = prev ? (s.count <= prev ? s.count / prev : null) : null;
              return [s.label, n(s.count), pct(s.ofReceived), i === 0 ? "-" : pct(step), s.hint];
            }),
          },
        ],
        notes: [FUNNEL_NOTE, `${n(f.rejected)} of these applications are currently rejected.`],
      };
    }
    case "interviews": {
      const ivs = raw.interviews.filter((i) => (!o.job || i.job_id === o.job) && inPeriod(i.starts_at, o.period)).sort((a, b) => b.starts_at.localeCompare(a.starts_at));
      const io = interviewOutcomes(raw, o);
      return {
        ...base,
        filters: filterLabels(o, false),
        summary: [
          ["Interviews", n(io.scheduled)],
          ["Completed", n(io.completed)],
          ["Cancelled", n(io.cancelled)],
          ["Rescheduled", n(io.rescheduled)],
        ],
        tables: [
          {
            title: "Interviews",
            columns: [
              { label: "Candidate", weight: 1.5 },
              { label: "Job", weight: 1.6 },
              { label: "Round", weight: 1.6 },
              { label: "Date and time", weight: 2.2 },
              { label: "Status" },
              { label: "Rescheduled", weight: 0.9 },
              { label: "Interviewers", weight: 1.8 },
              { label: "Feedback", align: "right", weight: 0.8 },
            ],
            rows: ivs.map((i) => [i.candidate_name, i.job_title, i.round_name, interviewTime(i.starts_at, i.timezone), i.status, raw.rescheduledIds.has(i.interview_id) ? "Yes" : "No", (i.interviewer_names ?? []).join(", ") || "-", n(i.feedback_count)]),
            empty: "No interviews in this period.",
          },
        ],
        notes: ["Interviews whose start time falls in the period."],
      };
    }
    case "decisions": {
      const apps = new Map(raw.apps.map((a) => [a.application_id, a]));
      const rows = raw.history
        .filter((h) => (h.new_status === "selected" || h.new_status === "rejected") && inPeriod(h.changed_at, o.period))
        .map((h) => ({ h, a: apps.get(h.application_id) }))
        .filter((x): x is { h: (typeof raw.history)[number]; a: NonNullable<typeof x.a> } => !!x.a && (!o.job || x.a.job_id === o.job))
        .sort((x, y) => y.h.changed_at.localeCompare(x.h.changed_at));
      const sel = rows.filter((r) => r.h.new_status === "selected").length;
      return {
        ...base,
        filters: filterLabels(o, false),
        summary: [
          ["Decisions", n(rows.length)],
          ["Selected", n(sel)],
          ["Rejected", n(rows.length - sel)],
        ],
        tables: [
          {
            title: "Decisions",
            columns: [
              { label: "Candidate", weight: 1.6 },
              { label: "Email", weight: 2 },
              { label: "Job", weight: 1.8 },
              { label: "Decision" },
              { label: "Decided on" },
              { label: "Decided by", weight: 1.3 },
              { label: "Current status", weight: 1.2 },
            ],
            rows: rows.map(({ h, a }) => [a.candidate_name, a.candidate_email, a.job_title, STATUS_META[h.new_status].label, formatDateUTC(h.changed_at), h.changed_by, STATUS_META[a.status].label]),
            empty: "No hiring decisions in this period.",
          },
        ],
        notes: ["Every move to Selected or Rejected made in the period. A later change is shown in Current status."],
      };
    }
  }
}

export function reportFileName(key: ReportKey, period: Period, ext: "csv" | "pdf"): string {
  const day = new Date().toISOString().slice(0, 10);
  return `hirewise-${key}-${period.key}-${day}.${ext}`;
}
