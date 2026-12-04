"use client";

import { DateRangeParams } from "@/components/filters/date-param";
import { ListToolbar, SelectParam } from "@/components/filters/list-controls";

const TYPES = [
  { value: "all", label: "All activity" },
  { value: "jobs", label: "Jobs" },
  { value: "pipeline", label: "Pipeline" },
  { value: "interviews", label: "Interviews" },
  { value: "users", label: "Users" },
  { value: "settings", label: "Settings" },
  { value: "reports", label: "Reports" },
];

export function ActivityFilters() {
  return (
    <ListToolbar clearKeys={["category", "from", "to"]}>
      <SelectParam name="category" label="Filter by type" options={TYPES} />
      <DateRangeParams />
    </ListToolbar>
  );
}
