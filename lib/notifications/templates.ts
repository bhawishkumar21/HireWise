/**
 * HireWise e-mail templates (HTML + plain text) for the eight Phase 7
 * notifications.
 *
 * Self-contained on purpose (no imports): the same file renders in Next.js
 * and from plain Node (`node scripts/render-email-previews.mjs`).
 *
 * Safety rules:
 *  - Every dynamic value goes through esc() before it reaches HTML.
 *  - Links are only emitted for http(s) URLs (safeUrl).
 *  - Templates only read the allow-listed payload fields written by the
 *    database triggers: no HR notes, feedback, rejection reasons, AI
 *    analysis or resume contents ever reach a template.
 *  - Nothing is invented: no salaries, dates or terms that HR didn't enter.
 */

export const EMAIL_EVENT_TYPES = [
  "application_submitted",
  "resume_processed",
  "screening_completed",
  "application_shortlisted",
  "application_rejected",
  "interview_scheduled",
  "interview_rescheduled",
  "candidate_selected",
] as const;
export type EmailEventType = (typeof EMAIL_EVENT_TYPES)[number];
export type RecipientRole = "candidate" | "hr" | "interviewer";

export interface RenderContext {
  appUrl: string;
  /** IANA zone for dates that have no zone of their own (application dates). */
  orgTimezone: string;
  recipientName: string;
  recipientRole: RecipientRole;
  /** Set in test mode: the address the e-mail would have gone to. */
  redirectedFrom?: string;
}

export interface RenderedEmail {
  template: string;
  subject: string;
  html: string;
  text: string;
}

type Payload = Record<string, unknown>;

/* ------------------------------------------------------------------ helpers */

export function esc(value: unknown): string {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export function safeUrl(value: unknown): string | null {
  if (typeof value !== "string" || value.length > 500) return null;
  try {
    const u = new URL(value);
    return u.protocol === "https:" || u.protocol === "http:" ? u.toString() : null;
  } catch {
    return null;
  }
}

const str = (p: Payload, k: string, fallback = "") => {
  const v = p[k];
  return typeof v === "string" && v.trim() ? v.trim() : typeof v === "number" ? String(v) : fallback;
};
const firstName = (name: string) => name.trim().split(/\s+/)[0] || "there";

function validZone(tz: string, fallback = "UTC") {
  try {
    new Intl.DateTimeFormat("en-GB", { timeZone: tz });
    return tz;
  } catch {
    return fallback;
  }
}

function fmtDate(iso: string, tz: string) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return new Intl.DateTimeFormat("en-GB", { timeZone: validZone(tz), weekday: "long", day: "numeric", month: "long", year: "numeric" }).format(d);
}
function fmtTime(iso: string, tz: string) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return new Intl.DateTimeFormat("en-GB", { timeZone: validZone(tz), hour: "2-digit", minute: "2-digit", hour12: false }).format(d);
}
function zoneLabel(iso: string, tz: string) {
  const zone = validZone(tz);
  const d = new Date(iso);
  const offset = Number.isNaN(d.getTime())
    ? ""
    : (new Intl.DateTimeFormat("en-GB", { timeZone: zone, timeZoneName: "shortOffset" }).formatToParts(d).find((x) => x.type === "timeZoneName")?.value ?? "");
  return offset && offset !== zone ? `${zone}, ${offset}` : zone;
}
function fmtTimeRange(start: string, end: string, tz: string) {
  const a = fmtTime(start, tz);
  const b = fmtTime(end, tz);
  return a ? `${a}${b ? ` – ${b}` : ""} (${zoneLabel(start, tz)})` : "";
}

const MODE_LABEL: Record<string, string> = { online: "Online (video call)", onsite: "On-site", phone: "Phone" };
const RECOMMENDATION_LABEL: Record<string, string> = { strong_match: "Strong match", potential_match: "Potential match", low_match: "Low match" };

/* ------------------------------------------------------------------- layout */

const BRAND = "#0c6e5b";
const INK = "#14201c";
const MUTED = "#55625d";
const LINE = "#e3e8e6";

interface Block {
  html: string;
  text: string;
}

const p = (html: string, text: string): Block => ({
  html: `<p style="margin:0 0 16px;font-size:15px;line-height:1.6;color:${INK};">${html}</p>`,
  text,
});

function details(rows: [string, string | null | undefined, string?][]): Block {
  const visible = rows.filter(([, v]) => v);
  return {
    html:
      `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:4px 0 20px;border:1px solid ${LINE};border-radius:10px;border-collapse:separate;">` +
      visible
        .map(
          ([label, value, rawHtml], i) =>
            `<tr><td style="padding:10px 14px;${i ? `border-top:1px solid ${LINE};` : ""}font-size:13px;color:${MUTED};width:38%;vertical-align:top;">${esc(label)}</td>` +
            `<td style="padding:10px 14px;${i ? `border-top:1px solid ${LINE};` : ""}font-size:14px;color:${INK};font-weight:600;vertical-align:top;">${rawHtml ?? esc(value)}</td></tr>`,
        )
        .join("") +
      `</table>`,
    text: visible.map(([label, value]) => `${label}: ${value}`).join("\n"),
  };
}

function note(title: string, body: string, tone: "info" | "notice" = "info"): Block {
  const bg = tone === "notice" ? "#fff7e6" : "#eef6f3";
  const border = tone === "notice" ? "#f0d9a8" : "#cfe5dd";
  return {
    html:
      `<div style="margin:0 0 20px;padding:12px 14px;background:${bg};border:1px solid ${border};border-radius:10px;font-size:14px;line-height:1.55;color:${INK};">` +
      `${title ? `<strong style="display:block;margin-bottom:4px;">${esc(title)}</strong>` : ""}<span style="white-space:pre-line;">${esc(body)}</span></div>`,
    text: `${title ? `${title}\n` : ""}${body}`,
  };
}

function button(label: string, url: string | null): Block {
  if (!url) return { html: "", text: "" };
  return {
    html:
      `<table role="presentation" cellpadding="0" cellspacing="0" style="margin:4px 0 24px;"><tr><td style="border-radius:8px;background:${BRAND};">` +
      `<a href="${esc(url)}" target="_blank" rel="noopener" style="display:inline-block;padding:12px 22px;font-size:15px;font-weight:600;color:#ffffff;text-decoration:none;border-radius:8px;">${esc(label)}</a>` +
      `</td></tr></table>`,
    text: `${label}: ${url}`,
  };
}

function layout(opts: { preheader: string; heading: string; blocks: Block[]; footer: string; ctx: RenderContext }): { html: string; text: string } {
  const test = opts.ctx.redirectedFrom
    ? {
        html: `<div style="margin:0 0 16px;padding:10px 14px;background:#fdecec;border:1px solid #f3c2c2;border-radius:10px;font-size:13px;color:#7a1f1f;"><strong>TEST MODE</strong> — this e-mail was meant for ${esc(opts.ctx.redirectedFrom)}.</div>`,
        text: `[TEST MODE — this e-mail was meant for ${opts.ctx.redirectedFrom}]\n\n`,
      }
    : { html: "", text: "" };

  const body = opts.blocks.map((b) => b.html).join("");
  const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="light">
<title>${esc(opts.heading)}</title>
</head>
<body style="margin:0;padding:0;background:#f3f6f5;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;color:transparent;">${esc(opts.preheader)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f3f6f5;">
<tr><td align="center" style="padding:24px 12px;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;">
<tr><td style="padding:0 4px 14px;font-size:18px;font-weight:700;letter-spacing:-0.2px;color:${BRAND};">HireWise</td></tr>
<tr><td style="background:#ffffff;border:1px solid ${LINE};border-radius:14px;padding:28px 24px;">
${test.html}<h1 style="margin:0 0 16px;font-size:21px;line-height:1.3;color:${INK};">${esc(opts.heading)}</h1>
${body}
</td></tr>
<tr><td style="padding:16px 8px 0;font-size:12px;line-height:1.5;color:${MUTED};text-align:center;">${esc(opts.footer)}<br>HireWise · AI-powered recruitment</td></tr>
</table>
</td></tr>
</table>
</body>
</html>`;
  const text = `${test.text}${opts.heading}\n${"=".repeat(Math.min(opts.heading.length, 60))}\n\n${opts.blocks
    .map((b) => b.text)
    .filter(Boolean)
    .join("\n\n")}\n\n--\n${opts.footer}\nHireWise · AI-powered recruitment\n`;
  return { html, text };
}

const CANDIDATE_FOOTER = "You're receiving this because you applied for a role through HireWise.";
const SIGNOFF = (): Block => p("Kind regards,<br>The HireWise hiring team", "Kind regards,\nThe HireWise hiring team");

/* --------------------------------------------------------------- templates */

type Renderer = (data: Payload, ctx: RenderContext) => RenderedEmail;

const link = (ctx: RenderContext, path: string) => `${ctx.appUrl}${path}`;

const applicationSubmitted: Renderer = (d, ctx) => {
  const name = str(d, "candidate_name", ctx.recipientName);
  const job = str(d, "job_title", "the role");
  const dept = str(d, "department");
  const applied = fmtDate(str(d, "applied_at"), ctx.orgTimezone);
  const { html, text } = layout({
    ctx,
    preheader: `Your application for ${job} has been received.`,
    heading: "Application received",
    footer: CANDIDATE_FOOTER,
    blocks: [
      p(`Hi ${esc(firstName(name))},`, `Hi ${firstName(name)},`),
      p(
        `Thank you for applying for the <strong>${esc(job)}</strong> role${dept ? ` in ${esc(dept)}` : ""}. Your application is now with our hiring team.`,
        `Thank you for applying for the ${job} role${dept ? ` in ${dept}` : ""}. Your application is now with our hiring team.`,
      ),
      details([
        ["Position", job],
        ["Department", dept],
        ["Submitted", applied],
      ]),
      p(
        "Our team reviews every application carefully. You can follow your application's progress at any time in your candidate portal.",
        "Our team reviews every application carefully. You can follow your application's progress at any time in your candidate portal.",
      ),
      button("View my applications", link(ctx, "/portal/applications")),
      SIGNOFF(),
    ],
  });
  return { template: "application_confirmation_v1", subject: `We received your application for ${job}`, html, text };
};

const resumeProcessed: Renderer = (d, ctx) => {
  const name = str(d, "candidate_name", ctx.recipientName);
  const status = str(d, "processing_status");
  const file = str(d, "resume_file_name");
  const job = str(d, "job_title");
  const failed = status === "failed";
  const review = status === "review_required";
  const heading = failed ? "We couldn't process your resume" : review ? "Your resume has been received" : "Your resume has been processed";
  const blocks: Block[] = [
    p(`Hi ${esc(firstName(name))},`, `Hi ${firstName(name)},`),
    failed
      ? p(
          `We weren't able to read your resume${file ? ` <strong>${esc(file)}</strong>` : ""} automatically. This usually happens with scanned images, unusual layouts or password-protected files.`,
          `We weren't able to read your resume${file ? ` (${file})` : ""} automatically. This usually happens with scanned images, unusual layouts or password-protected files.`,
        )
      : review
        ? p(
            `We've processed your resume${file ? ` <strong>${esc(file)}</strong>` : ""}. A member of our team will now review the details.`,
            `We've processed your resume${file ? ` (${file})` : ""}. A member of our team will now review the details.`,
          )
        : p(
            `Your resume${file ? ` <strong>${esc(file)}</strong>` : ""} has been processed successfully.`,
            `Your resume${file ? ` (${file})` : ""} has been processed successfully.`,
          ),
    details([
      ["Resume", file],
      ["Status", failed ? "Could not be processed" : review ? "Received — under review" : "Processed"],
      ["Related application", job],
    ]),
    failed
      ? note(
          "What you can do",
          "Upload a text-based PDF or Word (DOCX) file, up to 5 MB, from your candidate portal. Your applications stay with our hiring team in the meantime.",
          "notice",
        )
      : note("Next steps", "No action is needed. Keep your profile up to date in your candidate portal so our team always has your latest details."),
    button(failed ? "Upload a new resume" : "Open my profile", link(ctx, failed ? "/portal/resume" : "/portal/profile")),
    SIGNOFF(),
  ];
  const { html, text } = layout({ ctx, preheader: heading, heading, footer: CANDIDATE_FOOTER, blocks });
  return { template: `resume_${failed ? "failed" : review ? "review" : "processed"}_v1`, subject: heading, html, text };
};

const screeningCompleted: Renderer = (d, ctx) => {
  const candidate = str(d, "candidate_name", "Candidate");
  const job = str(d, "job_title", "the job");
  const rawScore = d.overall_match_score;
  const score = typeof rawScore === "number" || (typeof rawScore === "string" && rawScore !== "") ? Math.round(Number(rawScore)) : null;
  const rec = RECOMMENDATION_LABEL[str(d, "recommendation")] ?? "";
  const screeningId = str(d, "screening_id");
  const completed = str(d, "completed_at");
  const { html, text } = layout({
    ctx,
    preheader: `${candidate} — ${job}${score !== null ? `: ${score}/100` : ""}`,
    heading: "AI screening completed",
    footer: "Internal HR notification from HireWise. Do not forward to candidates.",
    blocks: [
      p(`Hi ${esc(firstName(ctx.recipientName))},`, `Hi ${firstName(ctx.recipientName)},`),
      p(
        `The AI screening for <strong>${esc(candidate)}</strong> against <strong>${esc(job)}</strong> has finished and the result is saved.`,
        `The AI screening for ${candidate} against ${job} has finished and the result is saved.`,
      ),
      details([
        ["Candidate", candidate],
        ["Job", job],
        ["Status", "Completed"],
        ["Match score", score !== null && Number.isFinite(score) ? `${score} / 100` : null],
        ["AI indication", rec],
        ["Completed", completed ? `${fmtDate(completed, ctx.orgTimezone)}, ${fmtTime(completed, ctx.orgTimezone)}` : null],
      ]),
      note("Advisory only", "AI screening never shortlists or rejects anyone. Review the evidence and make the decision in HireWise."),
      button("Open screening result", screeningId ? link(ctx, `/hr/screening/${encodeURIComponent(screeningId)}`) : link(ctx, "/hr/screening")),
    ],
  });
  return {
    template: "hr_screening_completed_v1",
    subject: `AI screening complete: ${candidate} — ${job}${score !== null && Number.isFinite(score) ? ` (${score}/100)` : ""}`,
    html,
    text,
  };
};

const applicationShortlisted: Renderer = (d, ctx) => {
  const name = str(d, "candidate_name", ctx.recipientName);
  const job = str(d, "job_title", "the role");
  const { html, text } = layout({
    ctx,
    preheader: `You've been shortlisted for ${job}.`,
    heading: "You've been shortlisted",
    footer: CANDIDATE_FOOTER,
    blocks: [
      p(`Hi ${esc(firstName(name))},`, `Hi ${firstName(name)},`),
      p(
        `Congratulations! After reviewing your application, our team has shortlisted you for the <strong>${esc(job)}</strong> role.`,
        `Congratulations! After reviewing your application, our team has shortlisted you for the ${job} role.`,
      ),
      note(
        "What happens next",
        "A recruiter will be in touch to arrange the next step, usually an interview. When an interview is scheduled you'll receive an e-mail with the date, time and joining details, and it will appear in your candidate portal.",
      ),
      button("View my application", link(ctx, "/portal/applications")),
      SIGNOFF(),
    ],
  });
  return { template: "candidate_shortlisted_v1", subject: `Good news about your application for ${job}`, html, text };
};

const applicationRejected: Renderer = (d, ctx) => {
  const name = str(d, "candidate_name", ctx.recipientName);
  const job = str(d, "job_title", "the role");
  const { html, text } = layout({
    ctx,
    preheader: `An update on your application for ${job}.`,
    heading: "An update on your application",
    footer: CANDIDATE_FOOTER,
    blocks: [
      p(`Hi ${esc(firstName(name))},`, `Hi ${firstName(name)},`),
      p(
        `Thank you for your interest in the <strong>${esc(job)}</strong> role and for the time you put into your application.`,
        `Thank you for your interest in the ${job} role and for the time you put into your application.`,
      ),
      p(
        "After careful consideration, we've decided not to move forward with your application for this position.",
        "After careful consideration, we've decided not to move forward with your application for this position.",
      ),
      p(
        "We genuinely appreciate your interest in joining us, and we encourage you to apply for future openings that match your skills and experience.",
        "We genuinely appreciate your interest in joining us, and we encourage you to apply for future openings that match your skills and experience.",
      ),
      button("Browse open roles", link(ctx, "/portal/jobs")),
      p("We wish you every success in your search.<br><br>Kind regards,<br>The HireWise hiring team", "We wish you every success in your search.\n\nKind regards,\nThe HireWise hiring team"),
    ],
  });
  return { template: "candidate_rejected_v1", subject: `Update on your application for ${job}`, html, text };
};

/** Group interview (0013): candidate names on the interviewer copy only. */
function groupCandidates(d: Payload): string[] {
  return Array.isArray(d.group_candidates) ? d.group_candidates.filter((x): x is string => typeof x === "string") : [];
}
const isGroupCopy = (d: Payload) => typeof d.session_id === "string" && d.session_id.length > 0;

function interviewRows(d: Payload, includeCandidate: boolean): [string, string | null, string?][] {
  const tz = str(d, "timezone", "UTC");
  const start = str(d, "starts_at");
  const end = str(d, "ends_at");
  const mode = str(d, "interview_type");
  const meeting = safeUrl(d.meeting_link);
  const location = str(d, "location");
  const round = str(d, "round_name");
  const roundNo = str(d, "round_number");
  const people = Array.isArray(d.interviewers) ? d.interviewers.filter((x): x is string => typeof x === "string").join(", ") : "";
  const group = isGroupCopy(d) || d.is_group === true;
  const names = groupCandidates(d);
  return [
    ...(includeCandidate
      ? ((isGroupCopy(d) && names.length ? [["Candidates", `${names.length}: ${names.join(", ")}`]] : [["Candidate", str(d, "candidate_name")]]) as [string, string][])
      : []),
    ["Position", str(d, "job_title")],
    // Each candidate's own round number; a group session can mix rounds, so the interviewer copy shows the round name only.
    ["Round", roundNo && !isGroupCopy(d) ? `Round ${roundNo} · ${round}` : round],
    ["Date", fmtDate(start, tz)],
    ["Time", fmtTimeRange(start, end, tz)],
    ["Format", `${MODE_LABEL[mode] ?? mode}${group ? " · group session" : ""}`],
    ...(mode === "onsite"
      ? ([["Location", location || "To be confirmed by your recruiter"]] as [string, string][])
      : meeting
        ? ([["Meeting link", meeting, `<a href="${esc(meeting)}" style="color:${BRAND};word-break:break-all;">${esc(meeting)}</a>`]] as [string, string, string][])
        : []),
    ["Interviewers", people || null],
  ];
}

function interviewBlocks(d: Payload, ctx: RenderContext, changed: boolean): Block[] {
  const isInterviewer = ctx.recipientRole === "interviewer";
  const group = isInterviewer && isGroupCopy(d);
  const count = groupCandidates(d).length;
  const job = str(d, "job_title", "the role");
  const candidate = str(d, "candidate_name", "the candidate");
  const round = str(d, "round_name", "Interview");
  const meeting = safeUrl(d.meeting_link);
  const instructions = str(d, "instructions");
  const blocks: Block[] = [p(`Hi ${esc(firstName(ctx.recipientName))},`, `Hi ${firstName(ctx.recipientName)},`)];

  // An interviewer added to an interview that already existed (panel change).
  if (isInterviewer && d.newly_assigned === true) {
    blocks.push(
      group
        ? p(
            `You've been added to the interview panel for a <strong>group interview</strong> — <strong>${esc(job)}</strong> (${esc(round)}) with ${count} candidates.`,
            `You've been added to the interview panel for a group interview — ${job} (${round}) with ${count} candidates.`,
          )
        : p(
            `You've been added to the interview panel for <strong>${esc(candidate)}</strong> — <strong>${esc(job)}</strong> (${esc(round)}).`,
            `You've been added to the interview panel for ${candidate} — ${job} (${round}).`,
          ),
    );
  } else if (changed) {
    blocks.push(note("The schedule for this interview has changed", "Please use the updated details below. The previous time no longer applies.", "notice"));
    const prev = (d.previous && typeof d.previous === "object" ? d.previous : {}) as Payload;
    const ptz = str(prev, "timezone", str(d, "timezone", "UTC"));
    const pstart = str(prev, "starts_at");
    if (pstart) {
      const pDate = fmtDate(pstart, ptz);
      const pTime = fmtTimeRange(pstart, str(prev, "ends_at"), ptz);
      blocks.push({
        html: `<p style="margin:0 0 12px;font-size:14px;color:${MUTED};">Previously: <span style="text-decoration:line-through;">${esc(pDate)}, ${esc(pTime)}</span></p>`,
        text: `Previously: ${pDate}, ${pTime} (no longer valid)`,
      });
    }
    blocks.push(p("<strong>New schedule</strong>", "NEW SCHEDULE"));
  } else {
    blocks.push(
      group
        ? p(
            `You've been assigned to a <strong>group interview</strong> for <strong>${esc(job)}</strong> (${esc(round)}) with ${count} candidates. All candidates join the same session.`,
            `You've been assigned to a group interview for ${job} (${round}) with ${count} candidates. All candidates join the same session.`,
          )
        : isInterviewer
        ? p(
            `You've been assigned to interview <strong>${esc(candidate)}</strong> for <strong>${esc(job)}</strong> (${esc(round)}).`,
            `You've been assigned to interview ${candidate} for ${job} (${round}).`,
          )
        : p(
            `We're pleased to invite you to the <strong>${esc(round)}</strong> for the <strong>${esc(job)}</strong> role.`,
            `We're pleased to invite you to the ${round} for the ${job} role.`,
          ),
    );
  }

  if (!isInterviewer && d.is_group === true) {
    blocks.push(p("This is a <strong>group interview</strong>: other candidates for this role will join the same session.", "This is a group interview: other candidates for this role will join the same session."));
  }
  blocks.push(details(interviewRows(d, isInterviewer)));
  if (instructions) blocks.push(note(isInterviewer ? "Instructions shared with the candidate" : "Instructions from the hiring team", instructions));

  if (group) {
    blocks.push(button("Open group interview", link(ctx, `/interviewer/sessions/${encodeURIComponent(str(d, "session_id"))}`)));
    blocks.push(p("After the session, please submit separate feedback for each candidate in the interviewer workspace.", "After the session, please submit separate feedback for each candidate in the interviewer workspace."));
  } else if (isInterviewer) {
    blocks.push(button("Open interview", link(ctx, `/interviewer/interviews/${encodeURIComponent(str(d, "interview_id"))}`)));
    blocks.push(p("After the interview, please submit your feedback in the interviewer workspace.", "After the interview, please submit your feedback in the interviewer workspace."));
  } else {
    blocks.push(button(meeting && str(d, "interview_type") !== "onsite" ? "Join online interview" : "View my interviews", meeting && str(d, "interview_type") !== "onsite" ? meeting : link(ctx, "/portal/interviews")));
    blocks.push(p("If you can't make this time, please reply to your recruiter as soon as possible.", "If you can't make this time, please reply to your recruiter as soon as possible."));
    blocks.push(SIGNOFF());
  }
  return blocks;
}

const interviewScheduled: Renderer = (d, ctx) => {
  const isInterviewer = ctx.recipientRole === "interviewer";
  const job = str(d, "job_title", "the role");
  const round = str(d, "round_name", "Interview");
  const group = isInterviewer && isGroupCopy(d);
  const subject = group
    ? `Group interview assigned: ${round} (${job}) — ${groupCandidates(d).length} candidates`
    : isInterviewer
      ? `Interview assigned: ${str(d, "candidate_name", "Candidate")} — ${round} (${job})`
      : `Interview scheduled: ${round} for ${job}`;
  const { html, text } = layout({
    ctx,
    preheader: `${round} on ${fmtDate(str(d, "starts_at"), str(d, "timezone", "UTC"))}`,
    heading: group ? "New group interview assigned" : isInterviewer ? "New interview assigned" : "Your interview is scheduled",
    footer: isInterviewer ? "You're receiving this because you're an interviewer on HireWise." : CANDIDATE_FOOTER,
    blocks: interviewBlocks(d, ctx, false),
  });
  return { template: group ? "interview_scheduled_interviewer_group_v1" : `interview_scheduled_${isInterviewer ? "interviewer" : "candidate"}_v1`, subject, html, text };
};

const interviewRescheduled: Renderer = (d, ctx) => {
  const isInterviewer = ctx.recipientRole === "interviewer";
  // 0011: set on the copy for an interviewer who was not on the panel before this change.
  const added = isInterviewer && d.newly_assigned === true;
  const job = str(d, "job_title", "the role");
  const round = str(d, "round_name", "Interview");
  const who = str(d, "candidate_name", "Candidate");
  const group = isInterviewer && isGroupCopy(d);
  const n = groupCandidates(d).length;
  const subject = group
    ? added
      ? `Group interview assigned: ${round} (${job}) — ${n} candidates`
      : `Group interview rescheduled: ${round} (${job}) — ${n} candidates`
    : added
      ? `Interview assigned: ${who} — ${round} (${job})`
      : isInterviewer
        ? `Interview rescheduled: ${who} — ${round} (${job})`
        : `Interview rescheduled: ${round} for ${job}`;
  const { html, text } = layout({
    ctx,
    preheader: added ? `${round} on ${fmtDate(str(d, "starts_at"), str(d, "timezone", "UTC"))}` : `New time: ${fmtDate(str(d, "starts_at"), str(d, "timezone", "UTC"))}`,
    heading: added ? (group ? "New group interview assigned" : "New interview assigned") : group ? "Group interview rescheduled" : "Your interview has been rescheduled",
    footer: isInterviewer ? "You're receiving this because you're an interviewer on HireWise." : CANDIDATE_FOOTER,
    blocks: interviewBlocks(d, ctx, true),
  });
  return {
    template: group
      ? added
        ? "interview_assigned_interviewer_group_v1"
        : "interview_rescheduled_interviewer_group_v1"
      : added
        ? "interview_assigned_interviewer_v1"
        : `interview_rescheduled_${isInterviewer ? "interviewer" : "candidate"}_v1`,
    subject,
    html,
    text,
  };
};

const candidateSelected: Renderer = (d, ctx) => {
  const name = str(d, "candidate_name", ctx.recipientName);
  const job = str(d, "job_title", "the role");
  const { html, text } = layout({
    ctx,
    preheader: `You've been selected for ${job}.`,
    heading: "Congratulations — you've been selected",
    footer: CANDIDATE_FOOTER,
    blocks: [
      p(`Hi ${esc(firstName(name))},`, `Hi ${firstName(name)},`),
      p(
        `We're delighted to let you know that you've been selected for the <strong>${esc(job)}</strong> role. Thank you for the time and effort you put into the process.`,
        `We're delighted to let you know that you've been selected for the ${job} role. Thank you for the time and effort you put into the process.`,
      ),
      note("Next steps", "Our team will contact you shortly with the next steps."),
      button("View my application", link(ctx, "/portal/applications")),
      SIGNOFF(),
    ],
  });
  return { template: "candidate_selected_v1", subject: `Congratulations — you've been selected for ${job}`, html, text };
};

const RENDERERS: Record<EmailEventType, Renderer> = {
  application_submitted: applicationSubmitted,
  resume_processed: resumeProcessed,
  screening_completed: screeningCompleted,
  application_shortlisted: applicationShortlisted,
  application_rejected: applicationRejected,
  interview_scheduled: interviewScheduled,
  interview_rescheduled: interviewRescheduled,
  candidate_selected: candidateSelected,
};

export function renderEmail(type: EmailEventType, payload: Payload, ctx: RenderContext): RenderedEmail {
  const out = RENDERERS[type](payload, ctx);
  // Subjects are plain text: strip control characters (header injection).
  const subject = out.subject.replace(/[\r\n\t]+/g, " ").slice(0, 200);
  return { ...out, subject: ctx.redirectedFrom ? `[TEST] ${subject}` : subject };
}
