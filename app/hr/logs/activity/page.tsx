import { History, SearchX } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { ActivityFilters } from "@/components/logs/activity-filters";
import { LOG_TABS } from "@/components/layout/log-tabs";
import { SubTabs } from "@/components/layout/sub-tabs";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { LocalTime } from "@/components/ui/local-time";
import { PageHeader } from "@/components/ui/page-header";
import { Pagination } from "@/components/ui/pagination";
import { SectionError } from "@/components/ui/section-error";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TBody, TD, TH, THead, TR } from "@/components/ui/table";
import { CATEGORY_LABEL, describe, listActivity, parseActivityParams } from "@/lib/activity";
import { requireHrPage } from "@/lib/hr-auth";

export const metadata: Metadata = { title: "Activity log" };

export default function ActivityPage({ searchParams }: PageProps<"/hr/logs/activity">) {
  return (
    <div className="flex flex-col gap-6">
      <PageHeader title="Email & Activity Logs" description="Who did what, and when. Records can't be edited or deleted." />
      <SubTabs tabs={LOG_TABS} label="Log sections" />
      <Suspense fallback={<Skeleton className="h-[30rem] rounded-2xl" />}>
        <List searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function List({ searchParams }: { searchParams: PageProps<"/hr/logs/activity">["searchParams"] }) {
  await connection();
  await requireHrPage();
  const p = parseActivityParams(await searchParams);
  const result = await listActivity(p).catch((err: unknown) => err as Error);
  if (result instanceof Error) {
    console.error(result);
    return <SectionError title="The activity log could not be loaded" error={result} />;
  }
  if (!result.available) {
    return (
      <Alert tone="warning" title="The activity log needs a database update">
        Run <code className="font-mono text-xs">supabase/migrations/0009_phase8_reports_admin.sql</code> in the Supabase SQL editor to turn it on. Recording starts from that moment; earlier job,
        user and settings changes were never recorded and are not recreated.
      </Alert>
    );
  }
  const query: Record<string, string> = {};
  if (p.category !== "all") query.category = p.category;
  if (p.from) query.from = p.from;
  if (p.to) query.to = p.to;

  return (
    <Card as="section" aria-label="Activity log" className="overflow-hidden">
      <div className="pt-4">
        <ActivityFilters />
      </div>
      {result.rows.length === 0 ? (
        <div className="border-t border-line">
          {Object.keys(query).length ? (
            <EmptyState icon={<SearchX />} title="No activity matches these filters" description="Try another type or date range." />
          ) : (
            <EmptyState icon={<History />} title="No activity yet" description="Actions appear here as HR works in HireWise." />
          )}
        </div>
      ) : (
        <Table caption="Activity">
          <THead>
            <tr>
              <TH>When</TH>
              <TH>Type</TH>
              <TH>What happened</TH>
              <TH>By</TH>
            </tr>
          </THead>
          <TBody>
            {result.rows.map((r) => {
              const { text, href } = describe(r);
              return (
                <TR key={r.activity_key}>
                  <TD className="text-xs whitespace-nowrap text-fg-muted">
                    <LocalTime iso={r.occurred_at} />
                  </TD>
                  <TD>
                    <Badge>{CATEGORY_LABEL[r.category] ?? r.category}</Badge>
                  </TD>
                  <TD className="min-w-[18rem]">
                    {href ? (
                      <Link href={href} className="text-fg hover:text-brand-ink hover:underline">
                        {text}
                      </Link>
                    ) : (
                      <span className="text-fg">{text}</span>
                    )}
                  </TD>
                  <TD className="whitespace-nowrap">
                    {r.actor_id ? (
                      r.actor_name
                    ) : (
                      <span className="text-fg-muted">{r.actor_name === "candidate" ? "Candidate" : r.actor_name === "system" ? "System" : r.actor_name}</span>
                    )}
                  </TD>
                </TR>
              );
            })}
          </TBody>
        </Table>
      )}
      <Pagination page={result.page} pageSize={result.pageSize} total={result.total} pathname="/hr/logs/activity" params={query} noun="entries" />
    </Card>
  );
}
