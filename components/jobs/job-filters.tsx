"use client";

import { ListToolbar, SearchParamInput, SelectParam } from "@/components/filters/list-controls";
import { JOB_SORT_OPTIONS, JOB_STATUS_META } from "@/lib/labels";
import { EMPLOYMENT_TYPES, JOB_STATUSES, type JobFilterOptions } from "@/lib/types";

export function JobFilters({ options }: { options: JobFilterOptions }) {
  return (
    <ListToolbar clearKeys={["q", "status", "department", "type", "location", "sort"]}>
      <SearchParamInput label="Search jobs" placeholder="Search title, department, location…" />
      <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap">
        <SelectParam
          name="status"
          label="Filter by status"
          options={[{ value: "all", label: "All statuses" }, ...JOB_STATUSES.map((s) => ({ value: s, label: JOB_STATUS_META[s].label }))]}
        />
        <SelectParam
          name="department"
          label="Filter by department"
          options={[
            { value: "all", label: "All departments" },
            ...options.departments.map((d) => ({ value: String(d.department_id), label: d.name })),
          ]}
        />
        <SelectParam
          name="type"
          label="Filter by employment type"
          options={[{ value: "all", label: "All types" }, ...EMPLOYMENT_TYPES.map((t) => ({ value: t, label: t }))]}
        />
        <SelectParam
          name="location"
          label="Filter by location"
          options={[{ value: "all", label: "All locations" }, ...options.locations.map((l) => ({ value: l, label: l }))]}
        />
        <SelectParam
          name="sort"
          label="Sort jobs"
          defaultValue="newest"
          options={JOB_SORT_OPTIONS.map((o) => ({ value: o.value, label: o.label }))}
          className="col-span-2 sm:col-span-1"
        />
      </div>
    </ListToolbar>
  );
}
