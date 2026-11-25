"use client";

import { ListToolbar, SearchParamInput, SelectParam } from "@/components/filters/list-controls";
import { useUrlParams } from "@/components/filters/use-url-params";

export function ScreeningFilters({ jobs }: { jobs: { job_id: string; title: string }[] }) {
  const { get, set } = useUrlParams();
  return (
    <ListToolbar clearKeys={["q", "job", "status", "from", "to"]}>
      <SearchParamInput label="Search by candidate" placeholder="Search candidate name…" />
      <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap sm:items-center">
        <SelectParam name="job" label="Filter by job" options={[{ value: "all", label: "All jobs" }, ...jobs.map((j) => ({ value: j.job_id, label: j.title }))]} />
        <SelectParam
          name="status"
          label="Filter by status"
          options={[
            { value: "all", label: "All statuses" },
            { value: "completed", label: "Completed" },
            { value: "processing", label: "Processing" },
            { value: "pending", label: "Pending" },
            { value: "failed", label: "Failed" },
          ]}
        />
        <label className="flex items-center gap-1.5 text-xs text-fg-subtle">
          From
          <input type="date" aria-label="From date" value={get("from")} onChange={(e) => set({ from: e.target.value || null })} className="control h-9 w-auto px-2" />
        </label>
        <label className="flex items-center gap-1.5 text-xs text-fg-subtle">
          To
          <input type="date" aria-label="To date" value={get("to")} onChange={(e) => set({ to: e.target.value || null })} className="control h-9 w-auto px-2" />
        </label>
      </div>
    </ListToolbar>
  );
}
