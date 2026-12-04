/** Format-neutral report: rendered to CSV or PDF. */
export interface ReportColumn {
  label: string;
  /** Relative width in the PDF (default 1). */
  weight?: number;
  align?: "left" | "right";
}

export interface ReportTable {
  title: string;
  columns: ReportColumn[];
  rows: string[][];
  /** Shown instead of an empty table. */
  empty?: string;
}

export interface ReportDocument {
  organization: string;
  title: string;
  /** e.g. ["Period: Last 30 days", "Job: All jobs"] */
  filters: string[];
  generatedAt: Date;
  generatedBy: string;
  summary: [string, string][];
  tables: ReportTable[];
  /** Plain-language notes on how numbers are counted. */
  notes: string[];
}

export function generatedLabel(d: Date): string {
  return new Intl.DateTimeFormat("en-GB", { dateStyle: "medium", timeStyle: "short", timeZone: "UTC" }).format(d) + " UTC";
}
