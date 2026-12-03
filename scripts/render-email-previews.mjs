#!/usr/bin/env node
/**
 * Renders every HireWise e-mail template to HTML + text files for review.
 *
 *   npm run email:preview            → writes to ./email-previews/ (git-ignored)
 *   npm run email:preview -- <dir>
 *
 * Uses obviously fictional SAMPLE values; these files are previews only and
 * are never sent. Requires Node 22.18+ / 24 (runs the .ts template directly).
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { renderEmail } from "../lib/notifications/templates.ts";

const out = resolve(process.argv[2] ?? "email-previews");
mkdirSync(out, { recursive: true });

const inDays = (d, h = 10) => {
  const t = new Date();
  t.setUTCDate(t.getUTCDate() + d);
  t.setUTCHours(h, 0, 0, 0);
  return t.toISOString();
};
const ctx = { appUrl: "http://localhost:3000", orgTimezone: "Asia/Karachi" };
const candidate = { ...ctx, recipientName: "Sample Candidate", recipientRole: "candidate" };
const interviewer = { ...ctx, recipientName: "Sample Interviewer", recipientRole: "interviewer" };
const hr = { ...ctx, recipientName: "Sample HR User", recipientRole: "hr" };
const app = { application_id: "00000000-0000-4000-8000-000000000001", candidate_name: "Sample Candidate", job_title: "Sample Job Title", department: "Sample Department", applied_at: new Date().toISOString() };
const iv = {
  interview_id: "00000000-0000-4000-8000-000000000002",
  candidate_name: "Sample Candidate",
  job_title: "Sample Job Title",
  round_number: 1,
  round_name: "Technical Interview",
  interview_type: "online",
  starts_at: inDays(3, 5),
  ends_at: inDays(3, 6),
  timezone: "Asia/Karachi",
  meeting_link: "https://meet.example.com/sample",
  location: null,
  instructions: "Sample instructions entered by HR.",
  interviewers: ["Sample Interviewer"],
};

const cases = [
  ["01-application-confirmation", "application_submitted", app, candidate],
  ["02a-resume-received-review", "resume_processed", { candidate_name: "Sample Candidate", processing_status: "review_required", resume_file_name: "sample-resume.pdf", job_title: "Sample Job Title" }, candidate],
  ["02b-resume-failed", "resume_processed", { candidate_name: "Sample Candidate", processing_status: "failed", resume_file_name: "sample-resume.pdf" }, candidate],
  ["03-hr-screening-completed", "screening_completed", { screening_id: "00000000-0000-4000-8000-000000000003", candidate_name: "Sample Candidate", job_title: "Sample Job Title", overall_match_score: 78.5, recommendation: "potential_match", completed_at: new Date().toISOString() }, hr],
  ["04-shortlisted", "application_shortlisted", app, candidate],
  ["05-rejected", "application_rejected", app, candidate],
  ["06a-interview-scheduled-candidate", "interview_scheduled", iv, candidate],
  ["06b-interview-scheduled-interviewer", "interview_scheduled", iv, interviewer],
  ["06c-interview-scheduled-onsite", "interview_scheduled", { ...iv, interview_type: "onsite", meeting_link: null, location: "Sample Office, Floor 3" }, candidate],
  ["07a-interview-rescheduled-candidate", "interview_rescheduled", { ...iv, starts_at: inDays(5, 9), ends_at: inDays(5, 10), previous: { starts_at: iv.starts_at, ends_at: iv.ends_at, timezone: "Asia/Karachi" } }, candidate],
  ["07b-interview-rescheduled-interviewer", "interview_rescheduled", { ...iv, starts_at: inDays(5, 9), ends_at: inDays(5, 10), previous: { starts_at: iv.starts_at, ends_at: iv.ends_at, timezone: "Asia/Karachi" } }, interviewer],
  ["08-final-selection", "candidate_selected", app, candidate],
  ["09-test-mode-banner", "application_submitted", app, { ...candidate, redirectedFrom: "sample.candidate@example.com" }],
];

const index = [];
for (const [name, type, payload, c] of cases) {
  const r = renderEmail(type, payload, c);
  writeFileSync(join(out, `${name}.html`), r.html);
  writeFileSync(join(out, `${name}.txt`), `Subject: ${r.subject}\nTemplate: ${r.template}\n\n${r.text}`);
  index.push(`<li><a href="${name}.html">${name}</a> — ${r.subject.replace(/</g, "&lt;")} <small>(${r.template}, <a href="${name}.txt">text</a>)</small></li>`);
}
writeFileSync(join(out, "index.html"), `<!doctype html><meta charset="utf-8"><title>HireWise e-mail previews</title><body style="font-family:system-ui;padding:24px"><h1>HireWise e-mail previews (sample data)</h1><ul>${index.join("")}</ul>`);
console.log(`Wrote ${cases.length} previews to ${out}`);
