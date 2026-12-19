#!/usr/bin/env node
/**
 * Builds the HireWise manual from docs/manual/*.md:
 *   docs/HireWise_Project_Manual.md            (all chapters combined)
 *   docs/HireWise_<topic>.md                   (supporting extracts)
 *   docs/HireWise_Complete_Project_Manual.pdf  (A4, cover, TOC with page numbers, diagrams)
 *
 * Usage (from the repository root):
 *   node docs/tools/build-manual.mjs [--md-only]
 *
 * The PDF step needs four packages that are deliberately NOT in the app's
 * package.json: marked, mermaid, pagedjs, playwright-core. Install them once in
 * any folder and point MANUAL_TOOLS_DIR at it:
 *   mkdir ../manual-tools && cd ../manual-tools && npm init -y
 *   npm i marked@15 mermaid@11 pagedjs@0.4.3 playwright-core
 *   MANUAL_TOOLS_DIR=../manual-tools node docs/tools/build-manual.mjs
 * Chrome (or Chromium) must be installed; override with CHROME_PATH.
 */
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { pathToFileURL, fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const DOCS = path.resolve(here, "..");
const SRC = path.join(DOCS, "manual");
const mdOnly = process.argv.includes("--md-only");
const AUDIT_DATE = "19 December 2026";

/* ---------------------------------------------------------------- Markdown */
const chapters = fs.readdirSync(SRC).filter((f) => /^\d\d-.*\.md$/.test(f)).sort();
const read = (f) => fs.readFileSync(path.join(SRC, f), "utf8").replace(/\r\n/g, "\n").trim();

const title = "# HireWise — Complete Project Architecture & Operations Manual";
const intro = `Generated from \`docs/manual/*.md\` by \`docs/tools/build-manual.mjs\`. Audit date: ${AUDIT_DATE}. Edit the chapter files, not this file.`;
const combined = [title, intro, ...chapters.map(read)].join("\n\n---\n\n") + "\n";
fs.writeFileSync(path.join(DOCS, "HireWise_Project_Manual.md"), combined);

const EXPORTS = [
  ["HireWise_Role_Permission_Matrix.md", "03-roles-access.md", "Role & Permission Matrix"],
  ["HireWise_Recruitment_Workflow.md", "04-pipeline.md", "Recruitment Workflow"],
  ["HireWise_API_Reference.md", "07-api.md", "API Reference"],
  ["HireWise_Database_Reference.md", "06-database.md", "Database Reference"],
  ["HireWise_Operational_Checklists.md", "05-operations.md", "Operational Guide & Checklists"],
];
for (const [out, src, name] of EXPORTS) {
  const head = `<!-- Generated from docs/manual/${src} by docs/tools/build-manual.mjs — edit the source chapter. -->\n\n> HireWise ${name} — extracted from the Complete Project Manual (audit date ${AUDIT_DATE}). Section numbers match the manual.\n\n`;
  fs.writeFileSync(path.join(DOCS, out), head + read(src) + "\n");
}
console.log(`✓ Markdown: HireWise_Project_Manual.md + ${EXPORTS.length} supporting files`);
if (mdOnly) process.exit(0);

/* ---------------------------------------------------------------- HTML */
const toolsDir = path.resolve(process.env.MANUAL_TOOLS_DIR ?? path.join(here, "node_modules", ".."));
const req = createRequire(path.join(toolsDir, "package.json"));
const resolveIn = (p) => req.resolve(p);
const load = async (name) => { const m = await import(pathToFileURL(resolveIn(name)).href); return m.default && !m.marked && !m.chromium ? m.default : m; };
const { marked } = await load("marked");
const { chromium } = await load("playwright-core");
const pkgDir = (name) => path.join(toolsDir, "node_modules", name);
const mermaidJs = path.join(pkgDir("mermaid"), "dist", "mermaid.min.js");
const pagedJs = path.join(pkgDir("pagedjs"), "dist", "paged.polyfill.js");
for (const f of [mermaidJs, pagedJs]) if (!fs.existsSync(f)) throw new Error(`Missing ${f}. See the usage note at the top of this file.`);

const esc = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const toc = [];
const used = new Set();
const slug = (t) => {
  let s = t.toLowerCase().replace(/<[^>]+>/g, "").replace(/&[a-z]+;/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "s";
  s = "s-" + s;
  let k = s, i = 2;
  while (used.has(k)) k = `${s}-${i++}`;
  used.add(k);
  return k;
};

marked.use({
  gfm: true,
  renderer: {
    heading({ tokens, depth }) {
      const html = this.parser.parseInline(tokens);
      const id = slug(html);
      if (depth <= 2) toc.push({ depth, id, html });
      const cls = depth === 1 ? ' class="chapter"' : "";
      return `<h${depth} id="${id}"${cls}>${html}</h${depth}>\n`;
    },
    code({ text, lang }) {
      if (lang === "mermaid") return `<figure class="diagram"><pre class="mermaid">${esc(text)}</pre></figure>\n`;
      return `<pre class="code"><code>${esc(text)}</code></pre>\n`;
    },
    codespan({ text }) {
      return text.length > 26 ? `<code class="long">${text}</code>` : `<code>${text}</code>`;
    },
    blockquote({ tokens }) {
      const inner = this.parser.parse(tokens);
      const kind = /IMPORTANT|WARNING|Gotcha|Data-protection|UI inconsistency/i.test(inner) ? "warn" : "note";
      return `<aside class="callout ${kind}">${inner}</aside>\n`;
    },
    table(token) {
      // default rendering wrapped for styling
      let h = "<thead><tr>" + token.header.map((c) => `<th>${this.parser.parseInline(c.tokens)}</th>`).join("") + "</tr></thead><tbody>";
      for (const row of token.rows) h += "<tr>" + row.map((c) => `<td>${this.parser.parseInline(c.tokens)}</td>`).join("") + "</tr>";
      const cols = token.header.length;
      return `<table class="cols-${cols}">${h}</tbody></table>\n`;
    },
  },
});

const body = chapters.map((f) => `<section class="chapter-wrap">${marked.parse(read(f))}</section>`).join("\n");
const tocHtml = toc
  .map((t) => `<li class="toc-${t.depth}"><a href="#${t.id}"><span>${t.html.replace(/<a [^>]*>|<\/a>/g, "")}</span><span class="fill"></span></a></li>`)
  .join("\n");

const css = fs.readFileSync(path.join(here, "manual.css"), "utf8");
const html = `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8">
<title>HireWise — Complete Project Architecture & Operations Manual</title>
<style>${css}</style>
<script>window.PagedConfig = { auto: false };</script>
<script src="${pathToFileURL(mermaidJs).href}"></script>
<script src="${pathToFileURL(pagedJs).href}"></script>
</head><body>
<section class="cover">
  <div class="cover-band"></div>
  <div class="cover-inner">
    <p class="cover-kicker">Architecture · Operations · Access Control</p>
    <h1 class="cover-title">HireWise</h1>
    <p class="cover-sub">Complete Project Architecture &amp; Operations Manual</p>
    <dl class="cover-meta">
      <div><dt>Based on</dt><dd>A source-code audit of the HireWise repository (Next.js 16 · Supabase · Gemini · n8n)</dd></div>
      <div><dt>Audit date</dt><dd>${AUDIT_DATE}</dd></div>
      <div><dt>Audience</dt><dd>Project owner and operators; developers new to the codebase</dd></div>
      <div><dt>Source</dt><dd>docs/manual/*.md → docs/tools/build-manual.mjs</dd></div>
    </dl>
    <p class="cover-note">Implemented behaviour is documented from the code. Recommendations and unverified items are labelled as such. No credentials or personal data are reproduced.</p>
  </div>
</section>
<section class="toc"><h1 class="toc-title">Contents</h1><ol class="toc-list">${tocHtml}</ol></section>
${body}
<script>
(async () => {
  try {
    mermaid.initialize({ startOnLoad: false, theme: "neutral", securityLevel: "strict",
      fontFamily: "Segoe UI, Arial, sans-serif", flowchart: { htmlLabels: false, useMaxWidth: true },
      er: { useMaxWidth: true }, sequence: { useMaxWidth: true }, state: { useMaxWidth: true } });
    window.__stage = "mermaid";
    await mermaid.run({ querySelector: "pre.mermaid" });
    window.__stage = "paged";
  } catch (e) { window.__mermaidError = String(e && e.message || e); }
  await new Paged.Previewer().preview();
  window.__done = true;
})();
</script>
</body></html>`;

const htmlPath = path.join(DOCS, "tools", ".manual-build.html");
fs.writeFileSync(htmlPath, html);

/* ---------------------------------------------------------------- PDF */
const chromePaths = [
  process.env.CHROME_PATH,
  "C:/Program Files/Google/Chrome/Application/chrome.exe",
  "C:/Program Files (x86)/Google/Chrome/Application/chrome.exe",
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  "/usr/bin/google-chrome",
  "/usr/bin/chromium",
].filter(Boolean);
const executablePath = chromePaths.find((p) => fs.existsSync(p));
if (!executablePath) throw new Error("Chrome not found. Set CHROME_PATH.");

const browser = await chromium.launch({ executablePath, args: ["--allow-file-access-from-files"] });
try {
  const page = await browser.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  page.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); if (process.env.MANUAL_DEBUG) console.log("[page]", m.type(), m.text().slice(0, 300)); });
  await page.goto(pathToFileURL(htmlPath).href);
  await page.waitForFunction(() => window.__done === true, null, { timeout: Number(process.env.MANUAL_TIMEOUT_MS ?? 600_000) })
    .catch(async (e) => { console.error("Render did not finish:", errors.slice(0, 5), await page.evaluate(() => ({ stage: window.__stage, pages: document.querySelectorAll(".pagedjs_page").length }))); throw e; });
  const report = await page.evaluate(() => ({
    mermaidError: window.__mermaidError ?? null,
    diagrams: document.querySelectorAll(".pagedjs_page figure.diagram svg").length,
    failedDiagrams: document.querySelectorAll(".pagedjs_page pre.mermaid:not([data-processed])").length,
    pages: document.querySelectorAll(".pagedjs_page").length,
    diagramPages: [...document.querySelectorAll(".pagedjs_page figure.diagram")].map((f) => Number(f.closest(".pagedjs_page").dataset.pageNumber)),
    tallestDiagramMm: Math.max(...[...document.querySelectorAll(".pagedjs_page figure.diagram svg")].map((s) => s.getBoundingClientRect().height / 3.7795)),
    overflowing: [...document.querySelectorAll(".pagedjs_page table, .pagedjs_page svg, .pagedjs_page pre")]
      .filter((el) => { const box = el.closest(".pagedjs_area"); return box && el.getBoundingClientRect().right > box.getBoundingClientRect().right + 2; })
      .map((el) => (el.closest("section")?.querySelector("h1,h2,h3")?.textContent ?? el.tagName).slice(0, 60)),
  }));
  const out = path.join(DOCS, "HireWise_Complete_Project_Manual.pdf");
  await page.pdf({ path: out, preferCSSPageSize: true, printBackground: true });
  console.log(`✓ PDF: ${path.relative(process.cwd(), out)} — ${report.pages} pages, ${report.diagrams} diagrams`);
  if (report.mermaidError) console.warn("! Mermaid error:", report.mermaidError);
  if (report.failedDiagrams) console.warn(`! ${report.failedDiagrams} diagram(s) not rendered`);
  if (report.overflowing.length) console.warn("! Wider than the text area:", report.overflowing);
  if (errors.length) console.warn("! Page errors:", errors.slice(0, 5));
  fs.writeFileSync(path.join(DOCS, "tools", ".last-build.json"), JSON.stringify(report, null, 2));
} finally {
  await browser.close();
  fs.rmSync(htmlPath, { force: true });
}
