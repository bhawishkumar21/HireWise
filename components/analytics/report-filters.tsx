"use client";

import { ListToolbar, SelectParam } from "@/components/filters/list-controls";
import { DateParam } from "@/components/filters/date-param";
import { useUrlParams } from "@/components/filters/use-url-params";
import { STATUS_META } from "@/lib/format";
import { APPLICATION_STATUS_ORDER } from "@/lib/labels";

const PERIOD_OPTIONS = [
  { value: "7d", label: "Last 7 days" },
  { value: "30d", label: "Last 30 days" },
  { value: "90d", label: "Last 90 days" },
  { value: "all-time", label: "All time" },
];

/** Period (preset or custom dates), job and — for downloads — application status. */
export function ReportFilters({ jobs, withStatus = false }: { jobs: { job_id: string; title: string }[]; withStatus?: boolean }) {
  const { get } = useUrlParams();
  const custom = Boolean(get("from") || get("to"));
  return (
    <ListToolbar clearKeys={["period", "from", "to", "job", "status"]}>
      <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap sm:items-center">
        <SelectParam name="period" label="Reporting period" defaultValue="30d" options={PERIOD_OPTIONS} className={custom ? "opacity-50" : undefined} />
        <SelectParam name="job" label="Job" options={[{ value: "all", label: "All jobs" }, ...jobs.map((j) => ({ value: j.job_id, label: j.title }))]} />
        {withStatus && (
          <SelectParam name="status" label="Application status" options={[{ value: "all", label: "All statuses" }, ...APPLICATION_STATUS_ORDER.map((s) => ({ value: s, label: STATUS_META[s].label }))]} />
        )}
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <DateParam name="from" label="From" />
        <DateParam name="to" label="To" />
      </div>
      {custom && <p className="w-full text-xs text-fg-subtle">Custom dates are in use — they replace the period above.</p>}
    </ListToolbar>
  );
}
