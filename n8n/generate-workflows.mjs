#!/usr/bin/env node
/**
 * Generates the ONE HireWise n8n workflow:
 *   n8n/workflows/hirewise-centralized-automation.json
 * plus the Google Sheets header templates (n8n/sheets-template/*.csv).
 *
 *   npm run n8n:generate                       (reads HIREWISE_APP_URL / GOOGLE_SHEETS_SPREADSHEET_ID from .env.local)
 *   HIREWISE_APP_URL=https://hr.example.com node n8n/generate-workflows.mjs
 *
 * Environment-specific values baked in (n8n 2.x blocks $env in nodes by
 * default): the HireWise URL (schedule path) and the spreadsheet id
 * (Settings node). Both can also be edited in the n8n editor after import.
 * Secrets are never written: nodes reference n8n credentials by id/name.
 *
 * Target: n8n 2.29 (also valid for n8n ≥ 1.80). Nodes: webhook 2 · code 2 ·
 * if 2 · switch 3.2 · removeDuplicates 2 · noOp 1 · googleSheets 4.5 ·
 * gmail 2.1 · respondToWebhook 1.1 · scheduleTrigger 1.2 · httpRequest 4.2 · stickyNote 1
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));
const OUT = process.env.N8N_WORKFLOWS_OUT || join(HERE, "workflows");
const BASE = (process.env.HIREWISE_APP_URL || "http://localhost:3000").replace(/\/+$/, "");
const SPREADSHEET_ID = process.env.GOOGLE_SHEETS_SPREADSHEET_ID || "REPLACE_WITH_SPREADSHEET_ID";
const WEBHOOK_PATH = "hirewise/events";

export const WORKFLOW_ID = "HwCentralAuto001";
export const CREDS = {
  inbound: { id: "HwCredInbound001", name: "HireWise → n8n webhook secret", type: "httpHeaderAuth" },
  callback: { id: "HwCredCallback01", name: "n8n → HireWise callback secret", type: "httpHeaderAuth" },
  gmail: { id: "HwCredGmail00001", name: "HireWise Gmail", type: "gmailOAuth2" },
  sheets: { id: "HwCredSheets0001", name: "HireWise Google Sheets", type: "googleSheetsOAuth2Api" },
};
const cred = (c) => ({ [c.type]: { id: c.id, name: c.name } });

/* ------------------------------------------------------------ sheet tabs */

export const TABS = {
  candidates: {
    sheet: "Candidates",
    key: "Candidate ID",
    headers: ["Candidate ID", "Candidate Name", "Email", "Phone", "Applied Job", "Application Date", "Resume File Reference", "Resume Status", "AI Resume Score", "Screening Status", "Application Status", "Final Decision", "Last Updated"],
  },
  applications: {
    sheet: "Applications",
    key: "Application ID",
    headers: ["Application ID", "Candidate ID", "Candidate Name", "Job Title", "Application Date", "AI Match Score", "Application Status", "Last Updated"],
  },
  interviews: {
    sheet: "Interviews",
    key: "Interview ID",
    headers: ["Interview ID", "Application ID", "Candidate Name", "Candidate Email", "Job Title", "Interview Round", "Interview Date", "Interview Time", "Timezone", "Interview Mode", "Meeting Link / Location", "Assigned Interviewer", "Interview Status", "Interview Result", "Last Updated"],
  },
  hiring: {
    sheet: "Hiring Records",
    key: "Application ID",
    headers: ["Application ID", "Candidate ID", "Candidate Name", "Job Title", "AI Match Score", "Interview Status", "Final Decision", "Selection Date", "Last Updated"],
  },
};

/* -------------------------------------------------------------- helpers */

let seq = 0;
const uid = (scope) => {
  seq++;
  let h = 0x811c9dc5;
  for (const ch of `${scope}:${seq}`) h = Math.imul(h ^ ch.charCodeAt(0), 0x01000193) >>> 0;
  const hex = (h.toString(16).padStart(8, "0") + seq.toString(16).padStart(4, "0")).padEnd(32, "0").slice(0, 32);
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-4${hex.slice(13, 16)}-8${hex.slice(17, 20)}-${hex.slice(20, 32)}`;
};
const ifTrue = (left) => ({
  conditions: {
    options: { caseSensitive: true, leftValue: "", typeValidation: "strict" },
    conditions: [{ id: uid("if"), leftValue: left, rightValue: true, operator: { type: "boolean", operation: "true", singleValue: true } }],
    combinator: "and",
  },
  options: {},
});
const link = (node, index = 0) => ({ node, type: "main", index });
const node = (name, type, typeVersion, position, parameters, extra = {}) => ({ parameters, id: uid(name), name, type, typeVersion, position, ...extra });
const code = (name, position, jsCode, extra) => node(name, "n8n-nodes-base.code", 2, position, { jsCode }, extra);
const sticky = (content, position, width, height) => node(`Note ${seq + 1}`, "n8n-nodes-base.stickyNote", 1, position, { content, width, height });

/* ---------------------------------------------------------- node code */

const EVENTS = [
  "application_submitted",
  "resume_processed",
  "screening_completed",
  "candidate_shortlisted",
  "candidate_rejected",
  "interview_scheduled",
  "interview_rescheduled",
  "candidate_selected",
];

const VALIDATE = `// Validates the event sent by the HireWise server (lib/notifications/service.ts).
const EVENTS = ${JSON.stringify(EVENTS)};
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const EMAIL = /^[^\\s@<>"]+@[^\\s@<>"]+\\.[^\\s@<>"]+$/;
const MAX_AGE_MS = 10 * 60 * 1000; // replay window

const b = $input.first().json.body ?? {};
const errors = [];
if (b.source !== 'hirewise') errors.push('source must be "hirewise"');
if (!EVENTS.includes(b.event_type)) errors.push('unsupported event_type "' + String(b.event_type) + '"');
if (!UUID.test(String(b.event_id ?? ''))) errors.push('event_id must be a UUID');
if (!UUID.test(String(b.attempt_token ?? ''))) errors.push('attempt_token must be a UUID');
if (!Number.isInteger(b.attempt) || b.attempt < 1) errors.push('attempt must be a positive integer');
const sentAt = Date.parse(String(b.sent_at ?? ''));
if (!Number.isFinite(sentAt) || Math.abs(Date.now() - sentAt) > MAX_AGE_MS) errors.push('sent_at is missing or outside the 10-minute window');
if (typeof b.deliver_email !== 'boolean') errors.push('deliver_email must be true or false');
if (typeof b.sync_records !== 'boolean') errors.push('sync_records must be true or false');
const r = b.record;
if (!r || typeof r !== 'object') errors.push('record is required');
else {
  if (!r.candidate_name) errors.push('record.candidate_name is required');
  if (b.sync_records && !r.candidate_id && !r.application_id) errors.push('record needs candidate_id or application_id');
  if (b.sync_records && String(b.event_type).startsWith('interview_') && !(r.interview && UUID.test(String(r.interview.interview_id ?? '')))) errors.push('record.interview.interview_id is required for interview events');
}
if (b.deliver_email) {
  const e = b.email;
  if (!e || typeof e !== 'object') errors.push('email is required when deliver_email is true');
  else {
    if (!EMAIL.test(String(e.to ?? ''))) errors.push('email.to must be a valid address');
    if (!e.subject || /[\\r\\n]/.test(e.subject)) errors.push('email.subject is required (single line)');
    if (!e.html) errors.push('email.html is required');
    if (e.reply_to && !EMAIL.test(String(e.reply_to))) errors.push('email.reply_to must be a valid address');
  }
}
return [{ json: errors.length ? { valid: false, errors, event_id: b.event_id ?? null } : { valid: true, ...b } }];`;

const SETTINGS = `// ⚙️ Settings — edit once after import.
// Spreadsheet id = the long id in the sheet URL: https://docs.google.com/spreadsheets/d/<THIS>/edit
const SPREADSHEET_ID = '${SPREADSHEET_ID}';
return $input.all().map((item) => ({ json: { ...item.json, _settings: { spreadsheet_id: SPREADSHEET_ID } } }));`;

const MAP_HEAD = `const ev = $input.first().json;
const r = ev.record;
// Only non-empty values are written, so an update never blanks a valid cell.
const clean = (o) => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== null && v !== undefined && v !== ''));
const rows = {};
const candidateBase = () => ({ 'Candidate ID': r.candidate_id, 'Candidate Name': r.candidate_name, 'Email': r.candidate_email, 'Phone': r.candidate_phone, 'Last Updated': r.updated_at });
const applicationBase = () => ({ 'Application ID': r.application_id, 'Candidate ID': r.candidate_id, 'Candidate Name': r.candidate_name, 'Job Title': r.job_title, 'Application Date': r.application_date, 'AI Match Score': r.ai_score, 'Application Status': r.application_status, 'Last Updated': r.updated_at });
const hiringBase = () => ({ 'Application ID': r.application_id, 'Candidate ID': r.candidate_id, 'Candidate Name': r.candidate_name, 'Job Title': r.job_title, 'AI Match Score': r.ai_score, 'Last Updated': r.updated_at });
if (ev.sync_records) {
`;
const MAP_TAIL = `
}
for (const k of Object.keys(rows)) {
  rows[k] = clean(rows[k]);
  const key = { candidates: 'Candidate ID', applications: 'Application ID', interviews: 'Interview ID', hiring: 'Application ID' }[k];
  if (!rows[k][key]) delete rows[k]; // no HireWise id → no row (never create anonymous rows)
}
return [{ json: { ...ev, rows } }];`;

const MAP_BODY = {
  application_submitted: `  // New application: candidate + application rows.
  rows.candidates = { ...candidateBase(), 'Applied Job': r.job_title, 'Application Date': r.application_date, 'Resume File Reference': r.resume_file, 'Application Status': r.application_status };
  rows.applications = applicationBase();`,
  resume_processed: `  // Resume processing outcome on the candidate row (no resume contents).
  rows.candidates = { ...candidateBase(), 'Resume File Reference': r.resume_file, 'Resume Status': r.resume_status };`,
  screening_completed: `  // Advisory AI score — never changes the application status.
  rows.candidates = { 'Candidate ID': r.candidate_id, 'Candidate Name': r.candidate_name, 'AI Resume Score': r.ai_score, 'Screening Status': r.screening_status, 'Last Updated': r.updated_at };
  if (r.application_id) {
    rows.applications = { 'Application ID': r.application_id, 'Candidate ID': r.candidate_id, 'Candidate Name': r.candidate_name, 'Job Title': r.job_title, 'AI Match Score': r.ai_score, 'Last Updated': r.updated_at };
    rows.hiring = hiringBase();
  }`,
  candidate_shortlisted: `  rows.candidates = { ...candidateBase(), 'Applied Job': r.job_title, 'Application Status': r.application_status };
  rows.applications = applicationBase();`,
  candidate_rejected: `  // Status only — the rejection reason stays in HireWise.
  rows.candidates = { ...candidateBase(), 'Applied Job': r.job_title, 'Application Status': r.application_status, 'Final Decision': r.final_decision };
  rows.applications = applicationBase();
  rows.hiring = { ...hiringBase(), 'Final Decision': r.final_decision };`,
  interview_scheduled: `  const i = r.interview;
  rows.interviews = { 'Interview ID': i.interview_id, 'Application ID': r.application_id, 'Candidate Name': r.candidate_name, 'Candidate Email': r.candidate_email, 'Job Title': r.job_title, 'Interview Round': i.round, 'Interview Date': i.date, 'Interview Time': i.time, 'Timezone': i.timezone, 'Interview Mode': i.mode, 'Meeting Link / Location': i.location_or_link, 'Assigned Interviewer': i.interviewers, 'Interview Status': i.status, 'Last Updated': r.updated_at };
  rows.applications = applicationBase();
  rows.candidates = { 'Candidate ID': r.candidate_id, 'Candidate Name': r.candidate_name, 'Application Status': r.application_status, 'Last Updated': r.updated_at };
  rows.hiring = { ...hiringBase(), 'Interview Status': i.status + ' — ' + i.round + ' on ' + i.date };`,
  interview_rescheduled: `  // Same Interview ID → the existing row is updated, never duplicated.
  const i = r.interview;
  rows.interviews = { 'Interview ID': i.interview_id, 'Application ID': r.application_id, 'Candidate Name': r.candidate_name, 'Candidate Email': r.candidate_email, 'Job Title': r.job_title, 'Interview Round': i.round, 'Interview Date': i.date, 'Interview Time': i.time, 'Timezone': i.timezone, 'Interview Mode': i.mode, 'Meeting Link / Location': i.location_or_link, 'Assigned Interviewer': i.interviewers, 'Interview Status': i.status, 'Last Updated': r.updated_at };
  rows.hiring = { ...hiringBase(), 'Interview Status': i.status + ' — ' + i.round + ' on ' + i.date };`,
  candidate_selected: `  rows.candidates = { ...candidateBase(), 'Applied Job': r.job_title, 'Application Status': r.application_status, 'Final Decision': r.final_decision };
  rows.applications = applicationBase();
  rows.hiring = { ...hiringBase(), 'Final Decision': r.final_decision, 'Selection Date': r.selection_date };`,
};

const BUILD_RESULT = `// Answer for HireWise: what Gmail and Google Sheets actually did.
const ev = $('Event').first().json;
const out = (name) => { try { return $(name).isExecuted ? $(name).first().json : null; } catch (e) { return null; } };
const errText = (j) => String(j?.error?.message ?? j?.error?.description ?? j?.error ?? j?.message ?? 'unknown error').slice(0, 400);

const TABS = [['candidates', 'Upsert Candidates'], ['applications', 'Upsert Applications'], ['interviews', 'Upsert Interviews'], ['hiring', 'Upsert Hiring Records']];
const problems = []; let written = 0;
for (const [key, nodeName] of TABS) {
  if (!ev.rows || !ev.rows[key]) continue;
  const j = out(nodeName);
  if (!j) problems.push(nodeName + ': did not run');
  else if (j.error) problems.push(nodeName + ': ' + errText(j));
  else written++;
}
const sheets = problems.length ? { status: 'failed', error: problems.join(' | ').slice(0, 900) }
  : written ? { status: 'synced', error: null } : { status: 'skipped', error: null };

let email;
if (!(ev.deliver_email && ev.email)) {
  email = { status: 'skipped', message_id: null, error: null, permanent: false };
} else {
  const g = out('Send e-mail (Gmail)') ?? { error: 'Gmail node did not run' };
  if (g.id && !g.error && (!Array.isArray(g.labelIds) || g.labelIds.includes('SENT'))) {
    email = { status: 'sent', message_id: String(g.id), error: null, permanent: false };
  } else {
    const msg = errText(g);
    // Bad address / malformed message can't succeed on retry; auth, quota (429) and 5xx can.
    const permanent = /invalid to header|invalid (recipient|address|email)|recipient address required|invalid argument/i.test(msg);
    email = { status: 'failed', message_id: null, error: 'Gmail: ' + msg, permanent };
  }
}
return [{ json: { event_id: ev.event_id, email, sheets } }];`;

/* ------------------------------------------------------------ workflow */

function build() {
  const nodes = [];
  const connections = {};
  const add = (n) => (nodes.push(n), n.name);
  const connect = (from, ...outputs) => {
    connections[from] = { main: outputs.map((o) => (o === null ? [] : (Array.isArray(o) ? o : [o]).map((t) => link(t)))) };
  };
  const ev = (path) => `$('Event').first().json${path}`;

  nodes.push(
    sticky(
      `## HireWise — Centralized Email & Candidate Automation\nOne webhook (**POST /webhook/${WEBHOOK_PATH}**, header **X-HireWise-Secret**) for every HireWise event.\n\n1. **Validate event** → 400 with errors if invalid\n2. **Skip repeated deliveries** — same event_id + attempt never runs twice\n3. **Settings** — set the spreadsheet id here once\n4. **Route by event type** (Switch) → one **Map** node per event decides which Google Sheets rows change\n5. **Upsert** Candidates / Applications / Interviews / Hiring Records (*append or update* by HireWise id, empty values never overwrite)\n6. **Send e-mail (Gmail)** — HTML rendered and escaped by HireWise\n7. **Respond with result** — HireWise records e-mail and Sheets outcomes separately and retries temporary failures\n\nBottom-left: **schedule path** (the former "Outbox Dispatcher") asks HireWise every 5 min to send due retries.\nNo Gemini node: HireWise already parsed and screened the resume with Gemini; n8n reuses that score.`,
      [-700, -620],
      620,
      460,
    ),
  );

  const hook = add(node("HireWise events", "n8n-nodes-base.webhook", 2, [-560, 0], { httpMethod: "POST", path: WEBHOOK_PATH, authentication: "headerAuth", responseMode: "responseNode", options: {} }, { webhookId: uid("hook"), credentials: cred(CREDS.inbound) }));
  const validate = add(code("Validate event", [-340, 0], VALIDATE));
  const valid = add(node("Valid?", "n8n-nodes-base.if", 2, [-120, 0], ifTrue("={{ $json.valid }}")));
  const reject = add(node("Reject (400)", "n8n-nodes-base.respondToWebhook", 1.1, [100, 200], { respondWith: "json", responseBody: "={{ JSON.stringify({ accepted: false, event_id: $json.event_id, errors: $json.errors }) }}", options: { responseCode: 400 } }));
  const dedupe = add(
    node(
      "Skip repeated deliveries",
      "n8n-nodes-base.removeDuplicates",
      2,
      [100, -40],
      { operation: "removeItemsSeenInPreviousExecutions", logic: "removeItemsWithAlreadySeenKeyValues", dedupeValue: "={{ $json.event_id + ':' + $json.attempt_token }}", options: { scope: "node" } },
      { alwaysOutputData: true, notes: "HireWise gives every attempt a new token, so genuine retries pass and replays are dropped." },
    ),
  );
  const fresh = add(node("New delivery?", "n8n-nodes-base.if", 2, [320, -40], ifTrue("={{ !!$json.event_id }}")));
  const duplicate = add(
    node("Duplicate (200)", "n8n-nodes-base.respondToWebhook", 1.1, [540, 160], {
      respondWith: "json",
      responseBody: "={{ JSON.stringify({ event_id: $('Validate event').first().json.event_id, duplicate: true, email: { status: 'skipped' }, sheets: { status: 'skipped' } }) }}",
      options: { responseCode: 200 },
    }),
  );
  const settings = add(code("Settings", [540, -40], SETTINGS));
  const sw = add(
    node("Route by event type", "n8n-nodes-base.switch", 3.2, [760, -40], {
      rules: {
        values: EVENTS.map((e) => ({
          conditions: {
            options: { caseSensitive: true, leftValue: "", typeValidation: "strict" },
            conditions: [{ id: uid(e), leftValue: "={{ $json.event_type }}", rightValue: e, operator: { type: "string", operation: "equals" } }],
            combinator: "and",
          },
          renameOutput: true,
          outputKey: e,
        })),
      },
      options: {},
    }),
  );
  const maps = EVENTS.map((e, i) => add(code(`Map: ${e}`, [1000, -460 + i * 120], MAP_HEAD + MAP_BODY[e] + MAP_TAIL)));
  const evNode = add(node("Event", "n8n-nodes-base.noOp", 1, [1240, -40], {}));

  // Sheets chain: for each tab, "has row?" → take row → upsert. Both paths continue to the next tab.
  const chain = [];
  let x = 1460;
  for (const [key, t] of Object.entries(TABS)) {
    const label = t.sheet;
    const has = add(node(`${label} row?`, "n8n-nodes-base.if", 2, [x, -40], ifTrue(`={{ !!(${ev(".rows")} && ${ev(`.rows.${key}`)}) }}`)));
    const take = add(code(`${label} row`, [x + 200, -200], `return [{ json: ${ev(`.rows.${key}`)} }];`));
    const up = add(
      node(
        `Upsert ${label}`,
        "n8n-nodes-base.googleSheets",
        4.5,
        [x + 400, -200],
        {
          operation: "appendOrUpdate",
          documentId: { __rl: true, value: "={{ $('Settings').first().json._settings.spreadsheet_id }}", mode: "id" },
          sheetName: { __rl: true, value: t.sheet, mode: "name" },
          columns: { mappingMode: "autoMapInputData", value: {}, matchingColumns: [t.key], schema: [] },
          // RAW: values are stored as text/numbers, never evaluated as formulas.
          options: { cellFormat: "RAW", handlingExtraData: "ignoreIt" },
        },
        { credentials: cred(CREDS.sheets), onError: "continueRegularOutput", retryOnFail: true, maxTries: 3, waitBetweenTries: 2000, notes: `Append or update by "${t.key}".` },
      ),
    );
    chain.push({ has, take, up });
    x += 640;
  }
  const sendQ = add(node("Send e-mail?", "n8n-nodes-base.if", 2, [x, -40], ifTrue(`={{ ${ev(".deliver_email")} === true && !!${ev(".email")} }}`)));
  const gmail = add(
    node(
      "Send e-mail (Gmail)",
      "n8n-nodes-base.gmail",
      2.1,
      [x + 220, -200],
      {
        resource: "message",
        operation: "send",
        sendTo: `={{ ${ev(".email.to")} }}`,
        subject: `={{ ${ev(".email.subject")} }}`,
        emailType: "html",
        message: `={{ ${ev(".email.html")} }}`,
        options: { appendAttribution: false, senderName: `={{ ${ev(".email.sender_name")} }}`, replyTo: `={{ ${ev(".email.reply_to")} || '' }}` },
      },
      { credentials: cred(CREDS.gmail), onError: "continueRegularOutput", notes: "No automatic retry here: HireWise retries temporary failures with backoff, so one attempt = at most one e-mail." },
    ),
  );
  const result = add(code("Build result", [x + 440, -40], BUILD_RESULT));
  const respond = add(node("Respond with result", "n8n-nodes-base.respondToWebhook", 1.1, [x + 660, -40], { respondWith: "json", responseBody: "={{ JSON.stringify($json) }}", options: { responseCode: 200 } }));

  // Schedule path (replaces the former separate "Outbox Dispatcher" workflow).
  const every = add(node("Every 5 minutes", "n8n-nodes-base.scheduleTrigger", 1.2, [-560, 520], { rule: { interval: [{ field: "minutes", minutesInterval: 5 }] } }));
  const dispatch = add(
    node(
      "Ask HireWise to send due events",
      "n8n-nodes-base.httpRequest",
      4.2,
      [-340, 520],
      { method: "POST", url: `${BASE}/api/n8n/dispatch`, authentication: "genericCredentialType", genericAuthType: "httpHeaderAuth", options: { timeout: 120000 } },
      { credentials: cred(CREDS.callback), retryOnFail: true, maxTries: 2, waitBetweenTries: 5000, notes: "Retries with backoff (1 → 5 → 15 → 60 min, max 5 attempts) and events whose instant dispatch failed." },
    ),
  );
  nodes.push(sticky(`### Schedule path\nEvery 5 minutes → POST ${BASE}/api/n8n/dispatch (Bearer callback secret).\nHireWise then sends due events back to the webhook above.`, [-700, 380], 520, 120));

  connect(hook, validate);
  connect(validate, valid);
  connect(valid, dedupe, reject);
  connect(dedupe, fresh);
  connect(fresh, settings, duplicate);
  connect(settings, sw);
  connect(sw, ...maps);
  for (const m of maps) connect(m, evNode);
  connect(evNode, chain[0].has);
  chain.forEach((c, i) => {
    const next = chain[i + 1]?.has ?? sendQ;
    connect(c.has, c.take, next);
    connect(c.take, c.up);
    connect(c.up, next);
  });
  connect(sendQ, gmail, result);
  connect(gmail, result);
  connect(result, respond);
  connect(every, dispatch);

  return {
    id: WORKFLOW_ID,
    name: "HireWise — Centralized Email & Candidate Automation",
    nodes,
    connections,
    active: false,
    settings: { executionOrder: "v1", saveDataSuccessExecution: "none", saveDataErrorExecution: "all", saveManualExecutions: true },
    pinData: {},
  };
}

/* ---------------------------------------------------------------- write */

mkdirSync(OUT, { recursive: true });
const file = join(OUT, "hirewise-centralized-automation.json");
writeFileSync(file, JSON.stringify(build(), null, 2) + "\n");

if (!process.env.N8N_WORKFLOWS_OUT) {
  const csvDir = join(HERE, "sheets-template");
  mkdirSync(csvDir, { recursive: true });
  for (const t of Object.values(TABS)) writeFileSync(join(csvDir, `${t.sheet}.csv`), t.headers.map((h) => (/[",]/.test(h) ? `"${h.replace(/"/g, '""')}"` : h)).join(",") + "\n");
  const credentials = [
    { id: CREDS.inbound.id, name: CREDS.inbound.name, type: "httpHeaderAuth", data: { name: "X-HireWise-Secret", value: "REPLACE_WITH_N8N_WEBHOOK_SECRET" } },
    { id: CREDS.callback.id, name: CREDS.callback.name, type: "httpHeaderAuth", data: { name: "Authorization", value: "Bearer REPLACE_WITH_HIREWISE_CALLBACK_SECRET" } },
  ];
  writeFileSync(join(HERE, "credentials.example.json"), JSON.stringify(credentials, null, 2) + "\n");
}
console.log(`Wrote ${file} (HireWise URL: ${BASE}, spreadsheet: ${SPREADSHEET_ID === "REPLACE_WITH_SPREADSHEET_ID" ? "not set — edit the Settings node" : "set"})`);
