import { AlertTriangle, CheckCircle2, Clock3, MailX, Send, Sheet } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { DateRangeParams } from "@/components/filters/date-param";
import { LOG_TABS } from "@/components/layout/log-tabs";
import { SubTabs } from "@/components/layout/sub-tabs";
import { ResyncRecordsButton } from "@/components/notifications/resync-button";
import { RetryNotificationButton } from "@/components/notifications/retry-button";
import { Alert } from "@/components/ui/alert";
import { Badge, type BadgeTone } from "@/components/ui/badge";
import { buttonStyles } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { LocalTime } from "@/components/ui/local-time";
import { PageHeader } from "@/components/ui/page-header";
import { Pagination } from "@/components/ui/pagination";
import { SectionError } from "@/components/ui/section-error";
import { Skeleton } from "@/components/ui/skeleton";
import { StatCard } from "@/components/ui/stat-card";
import { Table, TBody, TD, TH, THead, TR } from "@/components/ui/table";
import { requireHrPage } from "@/lib/hr-auth";
import { notificationConfig, notificationConfigProblems } from "@/lib/notifications/config";
import { EMAIL_EVENTS } from "@/lib/notifications/events";
import { getNotificationSummary, listNotifications, parseNotificationParams, type EmailStatus, type NotificationListParams } from "@/lib/notifications/queries";

export const metadata: Metadata = { title: "Email log" };

const SHEETS: Record<"pending" | "synced" | "failed" | "skipped", { label: string; tone: BadgeTone }> = {
  pending: { label: "Pending", tone: "neutral" },
  synced: { label: "Synced", tone: "success" },
  failed: { label: "Failed", tone: "danger" },
  skipped: { label: "Not needed", tone: "neutral" },
};

const STATUS: Record<EmailStatus, { label: string; tone: BadgeTone }> = {
  pending: { label: "Queued", tone: "neutral" },
  processing: { label: "Sending — not confirmed yet", tone: "info" },
  retry_scheduled: { label: "Retry scheduled", tone: "warning" },
  sent: { label: "Sent", tone: "success" },
  failed: { label: "Failed", tone: "danger" },
  skipped: { label: "Not sent (expired)", tone: "neutral" },
};

export default function EmailLogPage({ searchParams }: PageProps<"/hr/logs">) {
  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Email & Activity Logs"
        description="Every email HireWise has queued, whether Gmail confirmed it was sent, and whether the Google Sheets record was updated. Temporary failures are retried automatically."
      />
      <SubTabs tabs={LOG_TABS} label="Log sections" />
      <Suspense fallback={<Skeleton className="h-28 rounded-2xl" />}>
        <Overview />
      </Suspense>
      <Suspense fallback={<Skeleton className="h-[30rem] rounded-2xl" />}>
        <List searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function Overview() {
  await connection();
  await requireHrPage();
  const problems = notificationConfigProblems();
  const mode = notificationConfig.deliveryMode();
  const summary = await getNotificationSummary().catch((err: unknown) => err as Error);
  return (
    <>
      {problems.length > 0 ? (
        <Alert tone="warning" title="E-mail delivery is not fully configured">
          <ul className="list-disc pl-5">
            {problems.map((p) => (
              <li key={p}>{p}</li>
            ))}
          </ul>
        </Alert>
      ) : mode === "test" ? (
        <Alert tone="info" title="Test mode">
          Every e-mail is redirected to <strong className="text-fg">{notificationConfig.testRecipient()}</strong>. Google Sheets records are still written. Set EMAIL_DELIVERY_MODE=live to e-mail candidates, interviewers and HR.
        </Alert>
      ) : null}
      {summary instanceof Error ? (
        <SectionError title="Notification statistics could not be loaded" error={summary} />
      ) : (
        <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-5">
          <StatCard label="Sent" value={summary.sent} icon={CheckCircle2} tone="success" />
          <StatCard label="Waiting" value={summary.pending + summary.processing} icon={Clock3} tone="info" hint="Pending or with n8n" />
          <StatCard label="Retry scheduled" value={summary.retry_scheduled} icon={Send} tone="warning" />
          <StatCard label="Failed" value={summary.failed} icon={MailX} tone="danger" hint={summary.skipped ? `${summary.skipped} skipped (stale)` : undefined} />
          <StatCard label="Sheets sync failed" value={summary.sheets_failed ?? 0} icon={Sheet} tone="danger" href={summary.sheets_failed ? "/hr/logs?sheets=failed" : undefined} />
        </div>
      )}
    </>
  );
}

function filterHref(p: NotificationListParams, patch: Partial<NotificationListParams>) {
  const next = { ...p, ...patch, page: 1 };
  const sp = new URLSearchParams();
  if (next.status !== "all") sp.set("status", next.status);
  if (next.type !== "all") sp.set("type", next.type);
  if (next.sheets !== "all") sp.set("sheets", next.sheets);
  if (next.from) sp.set("from", next.from);
  if (next.to) sp.set("to", next.to);
  const qs = sp.toString();
  return qs ? `/hr/logs?${qs}` : "/hr/logs";
}

async function List({ searchParams }: Pick<PageProps<"/hr/logs">, "searchParams">) {
  await connection();
  await requireHrPage();
  const p = parseNotificationParams(await searchParams);
  const page = await listNotifications(p).catch((err: unknown) => err as Error);
  if (page instanceof Error) {
    console.error(page);
    return <SectionError title="Notifications could not be loaded" error={page} />;
  }
  const query: Record<string, string> = {};
  if (p.status !== "all") query.status = p.status;
  if (p.type !== "all") query.type = p.type;
  if (p.sheets !== "all") query.sheets = p.sheets;
  if (p.from) query.from = p.from;
  if (p.to) query.to = p.to;

  return (
    <Card as="section" aria-label="Notifications" className="overflow-hidden">
      <div className="flex flex-col gap-3 border-b border-line px-5 py-4 sm:px-6">
        <nav aria-label="Filter by status" className="flex flex-wrap gap-2">
          {(["all", "failed", "retry_scheduled", "pending", "processing", "sent", "skipped"] as const).map((s) => (
            <Link
              key={s}
              href={filterHref(p, { status: s })}
              aria-current={p.status === s ? "page" : undefined}
              className={buttonStyles({ size: "sm", variant: p.status === s ? "primary" : "ghost" })}
            >
              {s === "all" ? "All" : STATUS[s].label}
            </Link>
          ))}
          <Link
            href={filterHref(p, { sheets: p.sheets === "failed" ? "all" : "failed" })}
            aria-current={p.sheets === "failed" ? "page" : undefined}
            className={buttonStyles({ size: "sm", variant: p.sheets === "failed" ? "primary" : "ghost" })}
          >
            Sheets failed
          </Link>
        </nav>
        <DateRangeParams />
        <nav aria-label="Filter by e-mail type" className="flex flex-wrap gap-x-3 gap-y-1 text-xs">
          {(["all", ...Object.keys(EMAIL_EVENTS)] as (keyof typeof EMAIL_EVENTS | "all")[]).map((t) => (
            <Link
              key={t}
              href={filterHref(p, { type: t })}
              aria-current={p.type === t ? "page" : undefined}
              className={p.type === t ? "font-semibold text-brand-ink" : "text-fg-muted hover:text-fg"}
            >
              {t === "all" ? "All types" : EMAIL_EVENTS[t].label}
            </Link>
          ))}
        </nav>
      </div>

      {page.rows.length === 0 ? (
        <EmptyState icon={<Send />} title="No emails here" description="Notifications appear when candidates apply, HR changes a stage, interviews are scheduled or screenings finish." className="py-12" />
      ) : (
        <Table caption="Queued and sent e-mails">
          <THead>
            <TR>
              <TH>Event</TH>
              <TH>Recipient</TH>
              <TH>E-mail</TH>
              <TH>Sheets</TH>
              <TH>Attempts</TH>
              <TH>Queued</TH>
              <TH>
                <span className="sr-only">Actions</span>
              </TH>
            </TR>
          </THead>
          <TBody>
            {page.rows.map((r) => (
              <TR key={r.event_id}>
                <TD className="max-w-[22rem]">
                  <p className="font-semibold text-fg">{EMAIL_EVENTS[r.event_type]?.label ?? r.event_type}</p>
                  {r.subject && <p className="truncate text-xs text-fg-muted">{r.subject}</p>}
                  {r.last_error && r.status !== "sent" && (
                    <p className="mt-1 flex items-start gap-1 text-xs text-danger">
                      <AlertTriangle className="mt-0.5 size-3 shrink-0" aria-hidden /> <span className="line-clamp-2">{r.last_error}</span>
                    </p>
                  )}
                </TD>
                <TD>
                  <p className="text-sm text-fg">{r.recipient_name || r.recipient_email}</p>
                  <p className="text-xs text-fg-muted">
                    {r.recipient_email} · {r.recipient_role}
                  </p>
                  {r.candidate_name && r.related_candidate_id && (
                    <p className="text-xs text-fg-subtle">
                      About{" "}
                      <Link href={`/hr/candidates/${r.related_candidate_id}`} className="font-semibold text-brand-ink hover:underline">
                        {r.candidate_name}
                      </Link>
                    </p>
                  )}
                </TD>
                <TD>
                  {r.status === "failed" && /^Outcome unknown/i.test(r.last_error ?? "") ? (
                    <Badge tone="warning">Delivery unknown</Badge>
                  ) : (
                    <Badge tone={STATUS[r.status].tone}>{STATUS[r.status].label}</Badge>
                  )}
                  {r.status === "retry_scheduled" && (
                    <p className="mt-1 text-xs text-fg-muted">
                      next <LocalTime iso={r.next_attempt_at} />
                    </p>
                  )}
                  {r.status === "sent" && r.sent_at && (
                    <p className="mt-1 text-xs text-fg-muted">
                      <LocalTime iso={r.sent_at} />
                    </p>
                  )}
                </TD>
                <TD>
                  <Badge tone={SHEETS[r.sheets_status].tone}>{SHEETS[r.sheets_status].label}</Badge>
                  {r.sheets_status === "failed" && r.sheets_error && <p className="mt-1 line-clamp-2 max-w-[14rem] text-xs text-danger">{r.sheets_error}</p>}
                </TD>
                <TD className="text-sm text-fg-muted">
                  {r.retry_count} / {r.max_attempts}
                </TD>
                <TD className="text-xs text-fg-muted">
                  <LocalTime iso={r.created_at} />
                </TD>
                <TD className="space-y-1 text-right">
                  {r.sync_records && r.sheets_status === "failed" && <ResyncRecordsButton eventId={r.event_id} />}
                  {(r.status === "failed" || r.status === "skipped") && (
                    <RetryNotificationButton eventId={r.event_id} recipient={r.recipient_email} permanent={/^Permanent|5\d\d|invalid/i.test(r.last_error ?? "")} />
                  )}
                </TD>
              </TR>
            ))}
          </TBody>
        </Table>
      )}
      <div className="px-5 pb-4 sm:px-6">
        <Pagination page={page.page} pageSize={page.pageSize} total={page.total} pathname="/hr/logs" params={query} noun="e-mails" />
      </div>
    </Card>
  );
}
