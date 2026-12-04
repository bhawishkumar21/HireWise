"use client";

import { ListToolbar, SearchParamInput, SelectParam } from "@/components/filters/list-controls";
import { STATUS_META } from "@/lib/format";
import { APPLICATION_STATUS_ORDER } from "@/lib/labels";

export function ApplicantFilters({ jobs }: { jobs: { job_id: string; title: string }[] }) {
  return (
    <ListToolbar clearKeys={["q", "job", "status"]}>
      <SearchParamInput label="Search applicants" placeholder="Search name, email or job…" />
      <div className="grid grid-cols-2 gap-2 sm:flex">
        <SelectParam name="job" label="Filter by job" options={[{ value: "all", label: "All jobs" }, ...jobs.map((j) => ({ value: j.job_id, label: j.title }))]} />
        <SelectParam name="status" label="Filter by status" options={[{ value: "all", label: "All statuses" }, ...APPLICATION_STATUS_ORDER.map((s) => ({ value: s, label: STATUS_META[s].label }))]} />
      </div>
    </ListToolbar>
  );
}
