import { generatedLabel, type ReportDocument, type ReportTable } from "./document";

/*
 * Minimal PDF 1.4 writer for tabular reports: A4 landscape, the built-in
 * Helvetica fonts (WinAnsi), repeated table headers, "Page x of y" footers.
 * No dependencies. Text outside Latin-1 is replaced so the file always opens.
 */

const W = 842;
const H = 595;
const M = 40; // margin
const FOOT = 28;

// Helvetica advance widths (1/1000 em) for ASCII 32–126, from the standard AFM.
const HELV = [
  278, 278, 355, 556, 556, 889, 667, 191, 333, 333, 389, 584, 278, 333, 278, 278, 556, 556, 556, 556, 556, 556, 556, 556, 556, 556, 278, 278, 584, 584, 584, 556, 1015, 667, 667, 722, 722, 667, 611, 778, 722,
  278, 500, 667, 556, 833, 722, 778, 667, 778, 722, 667, 611, 722, 667, 944, 667, 667, 611, 278, 278, 278, 469, 556, 333, 556, 556, 500, 556, 556, 278, 556, 556, 222, 222, 500, 222, 833, 556, 556, 556, 556,
  333, 500, 278, 556, 500, 722, 500, 500, 500, 334, 260, 334, 584,
];

const REPLACE: Record<string, string> = { "–": "-", "—": "-", "‘": "'", "’": "'", "“": '"', "”": '"', "…": "...", "·": "-", "•": "-", "≥": ">=", "≤": "<=", "×": "x", " ": " " };

function clean(s: string): string {
  let out = "";
  for (const ch of s.normalize("NFC")) {
    const r = REPLACE[ch];
    if (r !== undefined) out += r;
    else {
      const c = ch.codePointAt(0)!;
      out += (c >= 32 && c <= 126) || (c >= 160 && c <= 255) ? ch : c === 9 || c === 10 || c === 13 ? " " : "?";
    }
  }
  return out;
}

function width(s: string, size: number, bold = false): number {
  let w = 0;
  for (const ch of s) {
    const c = ch.charCodeAt(0);
    w += c >= 32 && c <= 126 ? HELV[c - 32] : 556;
  }
  return (w * size * (bold ? 1.06 : 1)) / 1000;
}

function fit(s: string, max: number, size: number, bold = false): string {
  const t = clean(s);
  if (width(t, size, bold) <= max) return t;
  let lo = 0;
  let hi = t.length;
  while (lo < hi) {
    const mid = Math.ceil((lo + hi) / 2);
    if (width(t.slice(0, mid) + "...", size, bold) <= max) lo = mid;
    else hi = mid - 1;
  }
  return t.slice(0, lo) + "...";
}

/** Escape for a PDF literal string, encoding Latin-1 bytes as octal. */
function lit(s: string): string {
  let out = "";
  for (const ch of s) {
    const c = ch.charCodeAt(0);
    if (ch === "(" || ch === ")" || ch === "\\") out += "\\" + ch;
    else if (c > 126) out += "\\" + c.toString(8).padStart(3, "0");
    else out += ch;
  }
  return `(${out})`;
}

class Pages {
  pages: string[][] = [];
  y = 0;
  constructor() {
    this.newPage();
  }
  get ops() {
    return this.pages[this.pages.length - 1];
  }
  newPage() {
    this.pages.push([]);
    this.y = H - M;
  }
  ensure(space: number): boolean {
    if (this.y - space < M + FOOT) {
      this.newPage();
      return true;
    }
    return false;
  }
  text(x: number, y: number, s: string, size: number, opts: { bold?: boolean; gray?: number; align?: "left" | "right"; maxWidth?: number } = {}) {
    const t = opts.maxWidth ? fit(s, opts.maxWidth, size, opts.bold) : clean(s);
    const tx = opts.align === "right" ? x - width(t, size, opts.bold) : x;
    this.ops.push(`BT /${opts.bold ? "F2" : "F1"} ${size} Tf ${(opts.gray ?? 0.1).toFixed(2)} g ${tx.toFixed(1)} ${y.toFixed(1)} Td ${lit(t)} Tj ET`);
  }
  rect(x: number, y: number, w: number, h: number, gray: number) {
    this.ops.push(`${gray.toFixed(2)} g ${x.toFixed(1)} ${y.toFixed(1)} ${w.toFixed(1)} ${h.toFixed(1)} re f`);
  }
  line(x1: number, y1: number, x2: number, y2: number, gray = 0.85, lw = 0.5) {
    this.ops.push(`${gray.toFixed(2)} G ${lw} w ${x1.toFixed(1)} ${y1.toFixed(1)} m ${x2.toFixed(1)} ${y2.toFixed(1)} l S`);
  }
}

function drawTable(p: Pages, t: ReportTable) {
  const inner = W - 2 * M;
  const total = t.columns.reduce((s, c) => s + (c.weight ?? 1), 0);
  const widths = t.columns.map((c) => (inner * (c.weight ?? 1)) / total);
  const rowH = 18;
  const pad = 5;

  const header = () => {
    p.rect(M, p.y - rowH, inner, rowH, 0.93);
    let x = M;
    t.columns.forEach((c, i) => {
      const right = c.align === "right";
      p.text(right ? x + widths[i] - pad : x + pad, p.y - 12.5, c.label, 8, { bold: true, gray: 0.25, align: right ? "right" : "left", maxWidth: widths[i] - 2 * pad });
      x += widths[i];
    });
    p.y -= rowH;
  };

  p.ensure(28 + rowH * 2);
  p.text(M, p.y - 14, t.title, 12, { bold: true });
  p.y -= 24;
  if (t.rows.length === 0) {
    p.text(M, p.y - 12, t.empty ?? "No records for this selection.", 9, { gray: 0.4 });
    p.y -= 26;
    return;
  }
  header();
  for (const row of t.rows) {
    if (p.ensure(rowH)) header();
    let x = M;
    row.forEach((v, i) => {
      const right = t.columns[i]?.align === "right";
      p.text(right ? x + widths[i] - pad : x + pad, p.y - 12.5, v, 8.5, { align: right ? "right" : "left", maxWidth: widths[i] - 2 * pad });
      x += widths[i];
    });
    p.line(M, p.y - rowH, M + inner, p.y - rowH);
    p.y -= rowH;
  }
  p.y -= 16;
}

export function toPdf(doc: ReportDocument): Buffer {
  const p = new Pages();
  // Title block
  p.text(M, p.y - 10, doc.organization, 9, { gray: 0.4, bold: true });
  p.text(M, p.y - 34, doc.title, 20, { bold: true });
  p.y -= 50;
  p.text(M, p.y - 10, `Generated ${generatedLabel(doc.generatedAt)} by ${doc.generatedBy}`, 9, { gray: 0.4 });
  p.y -= 14;
  p.text(M, p.y - 10, doc.filters.join("   |   "), 9, { gray: 0.4, maxWidth: W - 2 * M });
  p.y -= 18;
  p.line(M, p.y, W - M, p.y, 0.7, 0.8);
  p.y -= 16;

  // Summary: label/value pairs in up to four columns.
  if (doc.summary.length) {
    const cols = 4;
    const cw = (W - 2 * M) / cols;
    for (let i = 0; i < doc.summary.length; i += cols) {
      p.ensure(36);
      doc.summary.slice(i, i + cols).forEach(([k, v], j) => {
        p.text(M + j * cw, p.y - 9, k, 8, { gray: 0.45, maxWidth: cw - 10 });
        p.text(M + j * cw, p.y - 26, v, 14, { bold: true, maxWidth: cw - 10 });
      });
      p.y -= 38;
    }
    p.y -= 6;
  }

  for (const t of doc.tables) drawTable(p, t);

  if (doc.notes.length) {
    p.ensure(20 + doc.notes.length * 12);
    p.text(M, p.y - 10, "Notes", 9, { bold: true, gray: 0.35 });
    p.y -= 16;
    for (const n of doc.notes) {
      p.ensure(12);
      p.text(M, p.y - 9, n, 8, { gray: 0.45, maxWidth: W - 2 * M });
      p.y -= 12;
    }
  }

  // Footers, now that the page count is known.
  const n = p.pages.length;
  p.pages.forEach((ops, i) => {
    ops.push(`BT /F1 8 Tf 0.55 g ${M} 22 Td ${lit(clean(`${doc.organization} - ${doc.title}`))} Tj ET`);
    const label = `Page ${i + 1} of ${n}`;
    ops.push(`BT /F1 8 Tf 0.55 g ${(W - M - width(label, 8)).toFixed(1)} 22 Td ${lit(label)} Tj ET`);
  });

  // Assemble objects: 1 catalog, 2 pages, 3 F1, 4 F2, then page/content pairs.
  const objs: string[] = [];
  const pageIds = p.pages.map((_, i) => 5 + i * 2);
  objs[1] = "<< /Type /Catalog /Pages 2 0 R >>";
  objs[2] = `<< /Type /Pages /Kids [${pageIds.map((id) => `${id} 0 R`).join(" ")}] /Count ${n} >>`;
  objs[3] = "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>";
  objs[4] = "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>";
  p.pages.forEach((ops, i) => {
    const content = ops.join("\n");
    objs[pageIds[i]] = `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${W} ${H}] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ${pageIds[i] + 1} 0 R >>`;
    objs[pageIds[i] + 1] = `<< /Length ${Buffer.byteLength(content, "latin1")} >>\nstream\n${content}\nendstream`;
  });
  objs.push(`<< /Title ${lit(clean(doc.title))} /Producer (HireWise) /CreationDate (D:${doc.generatedAt.toISOString().replace(/[-:T]/g, "").slice(0, 14)}Z) >>`);
  const infoId = objs.length - 1;

  let out = "%PDF-1.4\n%\xe2\xe3\xcf\xd3\n";
  const offsets: number[] = [];
  for (let id = 1; id < objs.length; id++) {
    offsets[id] = Buffer.byteLength(out, "latin1");
    out += `${id} 0 obj\n${objs[id]}\nendobj\n`;
  }
  const xref = Buffer.byteLength(out, "latin1");
  out += `xref\n0 ${objs.length}\n0000000000 65535 f \n`;
  for (let id = 1; id < objs.length; id++) out += `${String(offsets[id]).padStart(10, "0")} 00000 n \n`;
  out += `trailer\n<< /Size ${objs.length} /Root 1 0 R /Info ${infoId} 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return Buffer.from(out, "latin1");
}
