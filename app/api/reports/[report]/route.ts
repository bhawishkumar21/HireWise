import type { NextRequest } from "next/server";
import { resolvePeriod } from "@/lib/analytics/period";
import { loadRawData } from "@/lib/analytics/queries";
import { jsonError } from "@/lib/api";
import { recordAudit } from "@/lib/audit";
import { isResponse, requireHrApi } from "@/lib/hr-auth";
import { isUuid, oneOf, param } from "@/lib/list-params";
import { buildReport, REPORTS, reportFileName, type ReportKey } from "@/lib/reports/build";
import { toCsv } from "@/lib/reports/csv";
import { toPdf } from "@/lib/reports/pdf";
import { getAppSettings } from "@/lib/settings";
import { APPLICATION_STATUSES } from "@/lib/types";

/**
 * GET /api/reports/:report?format=csv|pdf&period=7d|30d|90d|all&from=&to=&job=&status=
 * HR only. Builds the report from live Supabase data and returns it as a download.
 */
export async function GET(request: NextRequest, ctx: RouteContext<"/api/reports/[report]">) {
  const actor = await requireHrApi();
  if (isResponse(actor)) return actor;
  const { report } = await ctx.params;
  const meta = REPORTS.find((r) => r.key === report);
  if (!meta) return jsonError(404, "Unknown report.");

  const sp = Object.fromEntries(request.nextUrl.searchParams);
  const format = oneOf(param(sp, "format"), ["csv", "pdf"] as const, "csv");
  const period = resolvePeriod(sp, "30d");
  const job = isUuid(param(sp, "job")) ? param(sp, "job") : null;
  const status = oneOf(param(sp, "status"), [...APPLICATION_STATUSES, "all"] as const, "all");

  try {
    const [raw, settings] = await Promise.all([loadRawData(), getAppSettings()]);
    const jobTitle = job ? (raw.jobs.find((j) => j.job_id === job)?.title ?? null) : null;
    if (job && !jobTitle) return jsonError(404, "That job no longer exists.");
    const doc = buildReport(meta.key as ReportKey, raw, { period, job, status, organization: settings.organization_name, generatedBy: actor.fullName, jobTitle });
    const body = format === "pdf" ? toPdf(doc) : Buffer.from(toCsv(doc), "utf8");
    await recordAudit(actor, {
      category: "reports",
      action: "report_exported",
      entityType: "report",
      entityId: meta.key,
      metadata: { report: meta.title, format, period: period.label, job: jobTitle, status },
    });
    return new Response(new Uint8Array(body), {
      headers: {
        "content-type": format === "pdf" ? "application/pdf" : "text/csv; charset=utf-8",
        "content-disposition": `attachment; filename="${reportFileName(meta.key as ReportKey, period, format)}"`,
        "cache-control": "no-store",
        "x-content-type-options": "nosniff",
      },
    });
  } catch (err) {
    console.error("[reports]", err);
    return jsonError(500, "The report could not be generated. Please try again.");
  }
}
